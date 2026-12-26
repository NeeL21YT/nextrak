/**
 * Server-only ticket prices from irctc.dev (https://irctc.dev/train-fare-api).
 * Prices are for the general quota and do not depend on the date.
 */
import "server-only";
import { cacheLife } from "next/cache";

const BASE_URL = "https://api.irctc.dev/api/v1";
/** The service has been seen to take 12 seconds. */
const TIMEOUT_MS = 20_000;

export type Fare = { code: string; name: string; rupees: number };
/** `unreserved`: a train with general coaches only, so there are no class prices. */
export type Fares = { fares: Fare[]; unreserved?: boolean };

/** Answers that mean "no price for this trip", not that something broke. */
const NO_PRICE = ["TRAIN_NOT_FOUND", "SOURCE_NOT_IN_ROUTE", "DESTINATION_NOT_IN_ROUTE"];

export const fareKey = () => process.env.IRCTC_API_KEY?.trim() || undefined;

function parseFare(item: unknown): Fare[] {
  const { class: code, className, totalFare } = (item ?? {}) as Record<string, unknown>;
  if (typeof code !== "string" || typeof totalFare !== "number" || !(totalFare > 0)) return [];
  return [{ code, name: typeof className === "string" ? className : code, rupees: totalFare }];
}

/** The price in each class, cheapest first. Empty if none is known. */
export async function fetchFares(train: string, from: string, to: string): Promise<Fares> {
  "use cache";
  cacheLife("hours"); // a short-lived cache, as the provider's terms allow

  const key = fareKey();
  if (!key) throw new Error("Fare key missing");
  const path = `/trains/${train}/fare?${new URLSearchParams({ from, to, class: "all", quota: "GN" })}`;
  let status: number;
  let body: { success?: unknown; fares?: unknown; code?: unknown } | null;
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { "x-api-key": key, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    body = await res.json().catch(() => null);
  } catch (error) {
    // Only the error's name: its message can quote header values, including the key.
    const reason = error instanceof Error ? error.name : "unknown error";
    throw new Error(`Fare request failed (${reason}) on ${path}`);
  }

  if (status === 400 && body?.code === "UNRESERVED_TRAIN") return { fares: [], unreserved: true };
  if (status === 404 || NO_PRICE.includes(String(body?.code))) return { fares: [] };
  if (status !== 200 || body?.success !== true || !Array.isArray(body.fares)) {
    throw new Error(`Fare bad response (${status}) on ${path}`);
  }
  return { fares: body.fares.flatMap(parseFare).sort((a, b) => a.rupees - b.rupees) };
}
