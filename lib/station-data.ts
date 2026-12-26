/**
 * Server-only station data. Names come from the Wikipedia list in stations.json,
 * then stations-extra.json (OpenStreetMap and datameet) for ones it lacks.
 * The files stay separate because their licenses differ. Coordinates from OpenStreetMap (gaps filled from datameet) in
 * station-coords.json. RailRadar is asked only for stations that file lacks.
 */
import "server-only";
import { cacheLife } from "next/cache";
import { straightLineKm } from "./geo";
import { request } from "./railradar";
import coords from "./station-coords.json";
import { searchStationList, type Station } from "./station-search";
import { JUNCTION, STATIONS } from "./stations";
import extra from "./stations-extra.json";
import list from "./stations.json";

// The demo stations keep the shorter names used everywhere else in the app.
const short: Record<string, string> = STATIONS;
const ALL: Station[] = ([...list, ...extra] as [string, string, string][]).map(([code, name, state]) => ({
  code,
  name: short[code] ?? name,
  state,
}));

async function fetchStationPoint(code: string) {
  "use cache";
  cacheLife("weeks");

  const { status, body } = await request(
    `/lookup/search/stations?q=${encodeURIComponent(code)}&limit=50`,
  );
  if (status !== 200 || !Array.isArray(body.data)) {
    throw new Error(`RailRadar bad response (${status}) on station search`);
  }
  const match = (body.data as Record<string, unknown>[]).find((item) => item?.code === code);
  const { lat, lng } = match ?? {};
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

export function searchStations(query: string) {
  return { stations: searchStationList(ALL, query) };
}

export function stationNames(codes: string[]) {
  return Object.fromEntries(
    ALL.filter((s) => codes.includes(s.code)).map((s) => [s.code, s.name]),
  );
}

/** Coordinates of a station, or null if unknown or unavailable. */
export async function stationPoint(code: string) {
  const saved = (coords as unknown as Record<string, [number, number] | undefined>)[code];
  if (saved) return { lat: saved[0], lng: saved[1] };
  // Only look up real codes, so made-up ones cannot use up the quota.
  if (!ALL.some((s) => s.code === code)) return null;
  try {
    return await fetchStationPoint(code);
  } catch (error) {
    console.warn(error instanceof Error ? error.message : "Station location unavailable");
    return null;
  }
}

const NEAR_JUNCTION_KM = 200;

/** True if a change at the junction is worth searching for this trip. */
export async function nearJunction(from: string, to: string) {
  const [junction, ...ends] = await Promise.all([JUNCTION, from, to].map(stationPoint));
  return (
    !!junction &&
    ends.every((end) => !!end && straightLineKm(junction, end) <= NEAR_JUNCTION_KM)
  );
}
