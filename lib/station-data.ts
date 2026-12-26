/**
 * Server-only station data. Names come from the Wikipedia list in stations.json,
 * then stations-extra.json (OpenStreetMap and datameet) for ones it lacks.
 * The files stay separate because their licenses differ. Coordinates from OpenStreetMap (gaps filled from datameet) in
 * station-coords.json. RailRadar is asked only for stations that file lacks.
 */
import "server-only";
import { cacheLife } from "next/cache";
import { straightLineKm, type Point } from "./geo";
import { JUNCTIONS, pickJunctions } from "./junctions";
import { request } from "./railradar";
import coords from "./station-coords.json";
import { matchStation, searchStationList, type Station } from "./station-search";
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

const MAJOR: Station[] = Object.entries(JUNCTIONS).map(([code, name]) => ({ code, name }));

export function findStation(name: string, code?: string) {
  const found = matchStation(ALL, MAJOR, name, code);
  return found && { code: found.code, name: found.name };
}

export function stationNames(codes: string[]) {
  return Object.fromEntries(
    codes.flatMap((code) => {
      // Junctions have a shorter name, and a few are missing from the lists.
      const name = JUNCTIONS[code] ?? ALL.find((s) => s.code === code)?.name;
      return name ? [[code, name]] : [];
    }),
  );
}

const saved = coords as unknown as Record<string, [number, number] | undefined>;
const savedPoint = (code: string): Point | undefined => {
  const at = saved[code];
  return at && { lat: at[0], lng: at[1] };
};

/** Junctions worth a change of trains between two stations, best first. */
export async function junctionsBetween(from: string, to: string) {
  const [a, b] = await Promise.all([from, to].map(stationPoint));
  if (!a || !b) return [];
  return pickJunctions(
    a,
    b,
    Object.keys(JUNCTIONS).flatMap((code) => {
      const at = savedPoint(code);
      return at ? [[code, at] as [string, Point]] : [];
    }),
  );
}

/** Coordinates of a station, or null if unknown or unavailable. */
export async function stationPoint(code: string) {
  const known = savedPoint(code);
  if (known) return known;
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

/** The closest stations to a point, nearest first. */
export function nearestStations(here: Point, limit = 3) {
  return ALL.flatMap((station) => {
    const at = savedPoint(station.code);
    return at ? [{ ...station, km: straightLineKm(here, at) }] : [];
  })
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}
