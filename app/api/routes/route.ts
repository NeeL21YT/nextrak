import { getTripData } from "../../../lib/railradar";
import { limited, LIMITS } from "../../../lib/rate-limit";
import { roadLeg } from "../../../lib/road-data";
import {
  junctionsBetween,
  nearJunction,
  stationNames,
  stationPoint,
} from "../../../lib/station-data";
import { straightLineKm } from "../../../lib/geo";
import { ALTERNATES, JUNCTION, searchesJunction } from "../../../lib/stations";
import type { Leg, TripQuery } from "../../../lib/types";

/** Driving to a junction farther than this, then taking a train, is not worth listing. */
const MAX_DRIVE_TO_JUNCTION_KM = 150;

/** The junction closest to `from` that has trains onward, if one is within reach. */
async function roadJunction(from: string, legs: Leg[], local: string | undefined) {
  if (local) return local;
  const codes = [...new Set(legs.map((leg) => leg.from))];
  const start = await stationPoint(from);
  if (!start) return undefined;
  const reachable = await Promise.all(
    codes.map(async (code) => {
      const at = await stationPoint(code);
      return { code, km: at ? straightLineKm(start, at) : Infinity };
    }),
  );
  return reachable
    .filter((j) => j.km <= MAX_DRIVE_TO_JUNCTION_KM)
    .sort((a, b) => a.km - b.km)[0]?.code;
}

// Strict patterns: these values end up in upstream URLs.
const RULES: [keyof TripQuery, RegExp, string][] = [
  ["from", /^[A-Z]{1,7}$/, "from must be a station code, e.g. ULG"],
  ["to", /^[A-Z]{1,7}$/, "to must be a station code, e.g. GHY"],
  ["train", /^(\d{5}|S-\d{3})?$/, "train must be empty or a 5-digit train number"],
  ["date", /^20\d{2}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"],
  ["at", /^([01]\d|2[0-3]):[0-5]\d$/, "at must be HH:MM (24-hour)"],
];

const badRequest = (error: string) => Response.json({ error }, { status: 400 });

const isRealDate = (date: string) => {
  const ms = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(date);
};

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = {} as TripQuery;
  for (const [name, pattern, message] of RULES) {
    const value = params.get(name) ?? "";
    if (!pattern.test(value)) return badRequest(message);
    query[name] = value;
  }
  if (!isRealDate(query.date)) return badRequest("date is not a real calendar date");
  if (query.from === query.to) return badRequest("from and to must differ");
  // After validation: a rejected request costs nothing, so it is not counted.
  const refused = limited(request, LIMITS.routes);
  if (refused) return refused;

  const searchChanges =
    searchesJunction(query.from, query.to) || (await nearJunction(query.from, query.to));
  const local =
    searchChanges &&
    query.from !== JUNCTION &&
    !(ALTERNATES[query.to] ?? [query.to]).includes(JUNCTION)
      ? JUNCTION
      : undefined;
  const changes = { local, others: await junctionsBetween(query.from, query.to) };
  const [data, toDestination] = await Promise.all([
    getTripData(query, changes),
    roadLeg(query.from, query.to),
  ]);
  const junction = await roadJunction(query.from, data.fromJunction, local);
  const toJunction = junction ? await roadLeg(query.from, junction) : undefined;
  const names = stationNames([
    query.from,
    query.to,
    ...data.toJunction.map((leg) => leg.to),
    ...(junction ? [junction] : []),
  ]);
  return Response.json({ ...data, names, road: { toDestination, toJunction, junction } });
}
