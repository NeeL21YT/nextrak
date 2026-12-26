/**
 * Server-only RailRadar client (https://railradar.in/docs). Falls back to
 * RailCore timetables, then to sample data.
 * Field names follow the published docs. Schedules and live delays were checked
 * with one real ULG to GHY search; other cases are still parsed defensively.
 */
import "server-only";
import { cacheLife } from "next/cache";
import { fetchRailCore, railCoreKey } from "./railcore";
import { sampleTripData } from "./sample";
import { addDays, istDateTime, weekday } from "./sample/dates";
import { ALTERNATES, JUNCTION, searchesJunction } from "./stations";
import { MIN_RECOMMENDED_BUFFER } from "./search";
import type { Leg, TripData, TripQuery } from "./types";

const BASE_URL = "https://api.railradar.in/v1";
const TIMEOUT_MS = 12000;
/** Upper bound on live-status requests per search, to protect the monthly quota. */
export const MAX_LIVE_LOOKUPS = 6;
/** With this many direct trains to choose from, no other junction is searched. */
const ENOUGH_DIRECT = 3;

/** Where to look for a change of trains. */
export type Changes = {
  local?: string; // always searched
  others: string[]; // searched, best first, only when direct trains are short
};

const defaultChanges = ({ from, to }: TripQuery): Changes => ({
  local: searchesJunction(from, to) ? JUNCTION : undefined,
  others: [],
});

export const FALLBACK_NOTICE = "Live data unavailable. Showing sample times.";
export const PARTIAL_NOTICE =
  "Some trains have no live delay data. Showing their scheduled times.";

export const RAILCORE_NOTICE =
  "Showing timetable times from RailCore. Live delays are not available.";

type Json = Record<string, unknown>;
const obj = (value: unknown): Json =>
  typeof value === "object" && value !== null ? (value as Json) : {};

const isTime = (v: unknown): v is string =>
  typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isDay = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isTrainNo = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9A-Za-z_-]{1,20}$/.test(v);

export async function request(path: string): Promise<{ status: number; body: Json }> {
  const key = process.env.RAILRADAR_API_KEY?.trim();
  if (!key) throw new Error("RailRadar key missing");
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.status, body: obj(await res.json().catch(() => null)) };
  } catch (error) {
    // Only the error's name is kept: its message can quote header values, including the key.
    const reason = error instanceof Error ? error.name : "unknown error";
    throw new Error(`RailRadar request failed (${reason}) on ${path}`);
  }
}

type BetweenTrain = {
  no: string;
  name: string;
  dep: string;
  depDay: number;
  arr: string;
  arrDay: number;
  runDays: string[] | null;
};

function parseBetweenTrain(item: unknown): BetweenTrain | null {
  const { train, from, to } = obj(item);
  const t = obj(train);
  const f = obj(from);
  const d = obj(to);
  if (!isTrainNo(t.number) || !isTime(f.departure) || !isTime(d.arrival)) return null;
  if (!isDay(f.day) || !isDay(d.day) || d.day < f.day) return null;
  return {
    no: t.number,
    name: typeof t.name === "string" ? t.name : t.number,
    dep: f.departure,
    depDay: f.day,
    arr: d.arrival,
    arrDay: d.day,
    runDays: Array.isArray(t.runDays)
      ? t.runDays.map((day) => String(day).toLowerCase())
      : null,
  };
}

const NO_SUCH_ROUTE = ["STATION_NOT_FOUND", "NOT_FOUND", "API:DATA_NOT_AVAILABLE"];

/** Trains at `from` on `date`. Schedules barely change, so cached for a day. */
async function fetchBetween(from: string, to: string, date: string) {
  "use cache";
  cacheLife("days");

  const path = `/trains/between/${encodeURIComponent(from)}/${encodeURIComponent(to)}`;
  const { status, body } = await request(`${path}?date=${encodeURIComponent(date)}`);
  const fetchedAt = new Date().toISOString();

  if (status === 404 && NO_SUCH_ROUTE.includes(String(obj(body.error).code))) {
    return { trains: [] as BetweenTrain[], fetchedAt };
  }
  const list = obj(body.data).trains;
  if (status !== 200 || body.success !== true || !Array.isArray(list)) {
    throw new Error(`RailRadar bad response (${status}) on ${path}`);
  }
  const trains = list.flatMap((item) => parseBetweenTrain(item) ?? []);
  if (list.length && !trains.length) throw new Error("RailRadar unknown response shape");
  return { trains, fetchedAt };
}

type LiveStatus = {
  delayMin: number;
  cancelled: boolean;
  /** Observed departure delay at stations the train has already left. */
  departed: Record<string, number>;
};

/** Live status for one run of a train. `null` means RailRadar has none. */
async function fetchLive(no: string, startDate: string) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 180, expire: 300 });

  const { status, body } = await request(
    `/trains/${encodeURIComponent(no)}/live?date=${encodeURIComponent(startDate)}`,
  );
  const fetchedAt = new Date().toISOString();

  // 404: nothing tracked yet. 422: does not run that day. 403: date out of range.
  const code = String(obj(body.error).code);
  if (status === 404 || status === 422 || code === "HISTORICAL_NOT_INCLUDED") {
    return { live: null, fetchedAt };
  }
  const data = obj(body.data);
  if (status !== 200 || body.success !== true || typeof data.delayMinutes !== "number") {
    throw new Error(`RailRadar bad response (${status}) on live status for ${no}`);
  }
  const departed: Record<string, number> = {};
  for (const item of Array.isArray(data.route) ? data.route : []) {
    const stop = obj(item);
    if (
      typeof stop.stationCode === "string" &&
      stop.actualDeparture &&
      typeof stop.delayDeparture === "number"
    ) {
      departed[stop.stationCode] = stop.delayDeparture;
    }
  }
  const live: LiveStatus = {
    delayMin: data.delayMinutes,
    cancelled: /cancel/i.test(String(data.status)),
    departed,
  };
  return { live, fetchedAt };
}

type Run = { leg: Leg; startDate: string };

async function liveTripData(
  query: TripQuery,
  changes: Changes,
  useRailCore = false,
): Promise<TripData> {
  const { from, to, date, at, train } = query;
  const destinations = ALTERNATES[to] ?? [to];
  const fetched: string[] = [];

  /** Legs for one station pair on one boarding date, running days applied. */
  async function runs(origin: string, end: string, day: string): Promise<Run[]> {
    if (useRailCore) {
      // Already limited to trains running that day.
      const { legs, fetchedAt } = await fetchRailCore(origin, end, day);
      fetched.push(fetchedAt);
      return legs.map((leg) => ({ leg, startDate: day }));
    }
    const { trains, fetchedAt } = await fetchBetween(origin, end, day);
    fetched.push(fetchedAt);
    return trains.flatMap((t) => {
      // RailRadar numbers journey days from 1 (the start date).
      const startDate = addDays(day, -Math.max(t.depDay - 1, 0));
      if (t.runDays && !t.runDays.includes(weekday(startDate))) return [];
      const leg: Leg = {
        no: t.no,
        name: t.name,
        from: origin,
        to: end,
        dep: istDateTime(day, t.dep),
        arr: istDateTime(addDays(day, t.arrDay - t.depDay), t.arr),
        delayMin: 0,
        source: "live",
      };
      return Date.parse(leg.arr) > Date.parse(leg.dep) ? [{ leg, startDate }] : [];
    });
  }

  /** One entry per train per day, preferring the first end station listed. */
  async function toAny(origin: string, ends: string[], days: string[]) {
    const lists = await Promise.all(
      days.flatMap((day) => ends.map((end) => runs(origin, end, day))),
    );
    const seen = new Map<string, Run>();
    for (const run of lists.flat()) {
      const id = `${run.leg.no}|${run.leg.dep.slice(0, 10)}`;
      if (!seen.has(id)) seen.set(id, run);
    }
    return [...seen.values()];
  }

  const firstDates = at >= "21:00" ? [date, addDays(date, 1)] : [date];
  const readyAt = Date.parse(istDateTime(date, at));
  const gap = MIN_RECOMMENDED_BUFFER * 60000;
  const connects = (x: Run, y: Run) =>
    x.leg.no !== y.leg.no && Date.parse(y.leg.dep) - Date.parse(x.leg.arr) >= gap;

  const usable = (junction: string) => junction !== from && !destinations.includes(junction);

  /** The trains into and out of one junction. */
  async function via(junction: string) {
    const [toIt, sameDay] = await Promise.all([
      toAny(from, [junction], firstDates),
      toAny(junction, destinations, [date]),
    ]);
    // Ask for one more day of connections only if some first train has none yet.
    const stranded = toIt
      .filter((x) => Date.parse(x.leg.dep) >= readyAt && !sameDay.some((y) => connects(x, y)))
      .sort((a, b) => Date.parse(a.leg.arr) - Date.parse(b.leg.arr))[0];
    const arrives = stranded?.leg.arr.slice(0, 10);
    const later = arrives
      ? await toAny(junction, destinations, [arrives > date ? arrives : addDays(date, 1)])
      : [];
    const fromIt = [...sameDay, ...later];
    const works = toIt.some(
      (x) => Date.parse(x.leg.dep) >= readyAt + gap && fromIt.some((y) => connects(x, y)),
    );
    return { toIt, fromIt, works };
  }

  /** A junction found by distance is a bonus: its failure keeps everything else. */
  const tryVia = (junction: string) =>
    via(junction).catch((error: unknown) => {
      console.warn(error instanceof Error ? error.message : "Junction search failed");
      return { toIt: [] as Run[], fromIt: [] as Run[], works: false };
    });

  const local = changes.local && usable(changes.local) ? changes.local : undefined;
  const [direct, home] = await Promise.all([
    toAny(from, destinations, firstDates),
    local ? via(local) : undefined,
  ]);

  const found = home ? [home] : [];
  const catchable = direct.filter(
    (r) => r.leg.no !== train && Date.parse(r.leg.dep) >= readyAt + gap,
  );
  if (catchable.length < ENOUGH_DIRECT && !home?.works) {
    const others = changes.others.filter((j) => j !== local && usable(j));
    // Two at once, then a third only if neither connects, to spare the quota.
    for (const batch of [others.slice(0, 2), others.slice(2, 3)]) {
      const results = await Promise.all(batch.map(tryVia));
      found.push(...results);
      if (results.some((r) => r.works)) break;
    }
  }
  const toJunction = found.flatMap((r) => r.toIt);
  const fromJunction = found.flatMap((r) => r.fromIt);

  const original = direct.find(
    (r) => r.leg.no === train && r.leg.to === to && r.leg.dep.startsWith(date),
  );

  // Live lookups: the original first, then the soonest trains of each kind.
  const soonest = (list: Run[], after: number, count: number) =>
    list
      .filter((r) => r.leg.no !== train && Date.parse(r.leg.dep) >= after)
      .sort((a, b) => Date.parse(a.leg.dep) - Date.parse(b.leg.dep))
      .slice(0, count);
  const nextDirect = soonest(direct, readyAt, 3);
  const nextTo = soonest(toJunction, readyAt, 2);
  const nextFrom = nextTo.length
    ? soonest(
        fromJunction.filter((r) => r.leg.from === nextTo[0].leg.to),
        Date.parse(nextTo[0].leg.arr) + gap,
        3,
      )
    : [];
  const wanted = [original, ...[0, 1, 2].flatMap((i) => [nextDirect[i], nextTo[i], nextFrom[i]])];

  // Only runs that have started recently can have live data.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const runId = (r: Run) => `${r.leg.no}|${r.startDate}`;
  const lookups = new Map<string, Run>();
  for (const run of useRailCore ? [] : wanted) {
    if (!run || lookups.size >= MAX_LIVE_LOOKUPS) continue;
    if (run.startDate <= today && run.startDate >= addDays(today, -3)) {
      lookups.set(runId(run), run);
    }
  }
  const statuses = new Map(
    await Promise.all(
      [...lookups].map(async ([id, run]) => {
        const { live, fetchedAt } = await fetchLive(run.leg.no, run.startDate);
        fetched.push(fetchedAt);
        return [id, live] as const;
      }),
    ),
  );

  let partial = false;
  const withDelay = (run: Run): Leg[] => {
    const live = statuses.get(runId(run));
    if (!live) {
      partial = true;
      return [run.leg];
    }
    if (live.cancelled) return [];
    // Once it has left the boarding station, that departure delay is the one that counts.
    const observed = live.departed[run.leg.from];
    const delayMin = Math.max(Math.round(observed ?? live.delayMin), 0);
    return [{ ...run.leg, delayMin, ...(observed !== undefined && { departed: true }) }];
  };

  const data: TripData = {
    query,
    original: original ? (withDelay(original)[0] ?? null) : null,
    direct: direct.flatMap(withDelay),
    toJunction: toJunction.flatMap(withDelay),
    fromJunction: fromJunction.flatMap(withDelay),
    source: "live",
    provider: useRailCore ? "RailCore" : "RailRadar",
    updatedAt: fetched.sort()[0] ?? new Date().toISOString(),
  };
  if (useRailCore) data.notice = RAILCORE_NOTICE;
  else if (partial) data.notice = PARTIAL_NOTICE;
  return data;
}

/** Live data when possible, otherwise the sample timetable. Never throws for API trouble. */
export async function getTripData(
  query: TripQuery,
  changes: Changes = defaultChanges(query),
): Promise<TripData> {
  const providers = [
    { name: "RailRadar", ready: !!process.env.RAILRADAR_API_KEY?.trim(), railCore: false },
    { name: "RailCore", ready: !!railCoreKey(), railCore: true },
  ];
  for (const { name, ready, railCore } of providers) {
    if (!ready) continue;
    try {
      return await liveTripData(query, changes, railCore);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown error";
      console.warn(`${name} unavailable. ${reason}`);
    }
  }
  return sampleTripData(query, FALLBACK_NOTICE);
}

export type TrainChoice = {
  no: string;
  name: string;
  dep: string; // HH:MM
  ends?: string; // where the whole run starts and ends, e.g. "Dekargaon to Guwahati"
};

/** Each lookup of a train's ends costs a request, so a long list is cut off. */
const MAX_ENDS = 12;

async function fetchEnds(no: string) {
  "use cache";
  cacheLife("weeks");

  const { status, body } = await request(`/trains/${encodeURIComponent(no)}`);
  const train = obj(obj(body.data).train);
  const start = obj(train.source).name;
  const end = obj(train.destination).name;
  if (status !== 200 || typeof start !== "string" || typeof end !== "string") {
    throw new Error(`RailRadar bad response (${status}) on train ${no}`);
  }
  return `${start} to ${end}`;
}

/**
 * Trains from `from` to `to` on `date`, for picking by name. One schedule
 * lookup, shared with the search through the cache. No live delays.
 */
export async function listTrains(
  from: string,
  to: string,
  date: string,
  withEnds = false,
): Promise<{ trains: TrainChoice[]; sample: boolean }> {
  const warn = (error: unknown) =>
    console.warn(error instanceof Error ? error.message : "Train list unavailable");

  if (process.env.RAILRADAR_API_KEY?.trim()) {
    try {
      const { trains } = await fetchBetween(from, to, date);
      const running = trains.filter((t) => {
        const startDate = addDays(date, -Math.max(t.depDay - 1, 0));
        return !t.runDays || t.runDays.includes(weekday(startDate));
      });
      const ends = await Promise.allSettled(
        withEnds ? running.slice(0, MAX_ENDS).map((t) => fetchEnds(t.no)) : [],
      );
      const list = running.map(({ no, name, dep }, i) => {
        const found = ends[i];
        return { no, name, dep, ...(found?.status === "fulfilled" && { ends: found.value }) };
      });
      return { trains: list, sample: false };
    } catch (error) {
      warn(error);
    }
  }
  if (railCoreKey()) {
    try {
      const { legs } = await fetchRailCore(from, to, date);
      const trains = legs.map((l) => ({ no: l.no, name: l.name, dep: l.dep.slice(11, 16) }));
      return { trains, sample: false };
    } catch (error) {
      warn(error);
    }
  }
  const { direct } = sampleTripData({ from, to, date, train: "", at: "00:00" });
  const trains = direct
    .filter((l) => l.to === to && l.dep.startsWith(date))
    .map((l) => ({ no: l.no, name: l.name, dep: l.dep.slice(11, 16) }));
  return { trains, sample: true };
}
