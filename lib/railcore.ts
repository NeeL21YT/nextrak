/**
 * Server-only RailCore client (https://railcore.tech/developers), the backup
 * timetable when RailRadar is unavailable. It has no live delays here.
 */
import "server-only";
import { cacheLife } from "next/cache";
import { istDateTime } from "./sample/dates";
import type { Leg } from "./types";

const DEFAULT_BASE_URL = "https://ir.railcore.tech/v1";
/** Shorter than RailRadar's, because it runs after RailRadar has already failed. */
const TIMEOUT_MS = 6000;

export const railCoreKey = () => process.env.RAILCORE_API_KEY?.trim() || undefined;

/** A time in India as an ISO string, from epoch ms. */
const toIST = (ms: number) =>
  `${new Date(ms + 330 * 60000).toISOString().slice(0, 19)}+05:30`;

/** RailCore gives a departure time and a duration, so overnight trips work out. */
function parseTrain(item: unknown, from: string, to: string, date: string): Leg | null {
  const t = (item ?? {}) as Record<string, unknown>;
  const no = t.train_number;
  const dep = t.departure_time;
  const minutes = t.duration_minutes;
  if (typeof no !== "string" || !/^[0-9A-Za-z_-]{1,20}$/.test(no)) return null;
  if (typeof dep !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(dep)) return null;
  if (typeof minutes !== "number" || !(minutes > 0)) return null;
  const name = [t.extended_train_name, t.train_name].find((v) => typeof v === "string" && v);
  const departs = istDateTime(date, dep);
  return {
    no,
    name: (name as string | undefined) ?? no,
    from,
    to,
    dep: departs,
    arr: toIST(Date.parse(departs) + minutes * 60000),
    delayMin: 0,
    source: "live",
  };
}

/** Trains leaving `from` for `to` on `date`. Cached for a day. */
export async function fetchRailCore(from: string, to: string, date: string) {
  "use cache";
  cacheLife("days");

  const key = railCoreKey();
  if (!key) throw new Error("RailCore key missing");
  const base = (process.env.RAILCORE_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  // The key is never sent unencrypted.
  if (!base.startsWith("https://")) throw new Error("RAILCORE_BASE_URL must start with https://");

  const params = new URLSearchParams({ from, to, date, match: "station", trains: "all" });
  const path = `/routes/trains?${params}`;
  let status: number;
  let body: Record<string, unknown>;
  try {
    const res = await fetch(`${base}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    body = ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  } catch (error) {
    // Only the error's name: its message can quote header values, including the key.
    const reason = error instanceof Error ? error.name : "unknown error";
    throw new Error(`RailCore request failed (${reason}) on ${path}`);
  }

  const fetchedAt = new Date().toISOString();
  const code = (body.error as { code?: unknown } | undefined)?.code;
  if (status === 404 && code === "NO_TRAINS_FOUND") return { legs: [] as Leg[], fetchedAt };

  const list = (body.data as { trains?: unknown } | undefined)?.trains;
  if (status !== 200 || body.success !== true || !Array.isArray(list)) {
    throw new Error(`RailCore bad response (${status}) on ${path}`);
  }
  const legs = list.flatMap((item) => parseTrain(item, from, to, date) ?? []);
  if (list.length && !legs.length) throw new Error("RailCore unknown response shape");
  return { legs, fetchedAt };
}
