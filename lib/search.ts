/** Pure trip planning. Safe to import in client components: no I/O, no secrets. */
import type { Leg, RoadOption, RouteOption, TripData, TripPlan, Verdict } from "./types";
import { bufferMinutes, verdictFor } from "./verdict";

/** Separate tickets, so only recommend routes with at least this much slack. */
export const MIN_RECOMMENDED_BUFFER = 30;
const MAX_ROUTES = 3;
/** Leaves at least one slot for a split journey when one exists. */
const MAX_DIRECT_WITH_SPLIT = 2;

const time = (iso: string, delayMin = 0) => Date.parse(iso) + delayMin * 60000;
const departs = (leg: Leg) => time(leg.dep, leg.delayMin);
const arrives = (leg: Leg) => time(leg.arr, leg.delayMin);
const finalArrival = (route: RouteOption) => arrives(route.legs[route.legs.length - 1]);
const smallestBuffer = (route: RouteOption) =>
  Math.min(route.boardBufferMin, route.connectBufferMin ?? Infinity);
/** Earliest arrival first; on a tie, the one with more slack. */
const byArrival = (a: RouteOption, b: RouteOption) =>
  finalArrival(a) - finalArrival(b) || smallestBuffer(b) - smallestBuffer(a);

const routeId = (route: RouteOption) =>
  route.legs.map((leg) => `${leg.no}@${leg.dep}`).join("+");

/** Sorts missed options below the rest, otherwise keeping their order. */
const missedLast = (a: { verdict?: Verdict }, b: { verdict?: Verdict }) =>
  Number(a.verdict === "missed") - Number(b.verdict === "missed");

/** The same route, judged for a passenger who reaches the station at `readyAt`. */
function rescore(route: RouteOption, readyAt: number): RouteOption {
  const boardBufferMin = bufferMinutes(readyAt, departs(route.legs[0]));
  const verdict = verdictFor(Math.min(boardBufferMin, route.connectBufferMin ?? Infinity));
  return { ...route, boardBufferMin, verdict };
}

/** The best routes a passenger ready at `readyAt` can still make. */
function routesFrom(data: TripData, readyAt: number): RouteOption[] {
  const { train } = data.query;
  const boardBuffer = (leg: Leg) => bufferMinutes(readyAt, departs(leg));
  const boardable = (leg: Leg) =>
    leg.no !== train && boardBuffer(leg) >= MIN_RECOMMENDED_BUFFER;

  const direct: RouteOption[] = data.direct
    .filter(boardable)
    .map((leg): RouteOption => {
      const boardBufferMin = boardBuffer(leg);
      return { kind: "direct", legs: [leg], boardBufferMin, verdict: verdictFor(boardBufferMin) };
    })
    .sort(byArrival);

  // Changing trains is pointless if one of the two already runs through and is no later.
  const beatenByDirect = (x: Leg, y: Leg) =>
    direct.some(
      ({ legs: [d] }) => (d.no === x.no || d.no === y.no) && arrives(d) <= arrives(y),
    );

  // A first train may offer a change at more than one junction.
  const taken = new Set<string>();

  // Only the best connection for each first train, so the three slots stay distinct.
  const split: RouteOption[] = data.toJunction
    .filter(boardable)
    .flatMap((x) => {
      const boardBufferMin = boardBuffer(x);
      return data.fromJunction
        .filter(
          (y) =>
            y.no !== x.no &&
            y.no !== train &&
            y.from === x.to &&
            bufferMinutes(arrives(x), departs(y)) >= MIN_RECOMMENDED_BUFFER &&
            !beatenByDirect(x, y),
        )
        .map((y): RouteOption => {
          const connectBufferMin = bufferMinutes(arrives(x), departs(y));
          return {
            kind: "split",
            legs: [x, y],
            boardBufferMin,
            connectBufferMin,
            verdict: verdictFor(Math.min(boardBufferMin, connectBufferMin)),
          };
        })
        .sort(byArrival)
        .slice(0, 1);
    })
    .sort(byArrival)
    .filter(({ legs: [x] }) => {
      const id = `${x.no}@${x.dep}`;
      if (taken.has(id)) return false;
      taken.add(id);
      return true;
    });

  const shownDirect = direct.slice(0, split.length ? MAX_DIRECT_WITH_SPLIT : MAX_ROUTES);
  return [...shownDirect, ...split.slice(0, MAX_ROUTES - shownDirect.length)];
}

export function planTrip(data: TripData, delayMin: number): TripPlan {
  const { date, at } = data.query;
  const onTimeAt = time(`${date}T${at}:00+05:30`);
  const readyAt = onTimeAt + delayMin * 60000;

  let original: TripPlan["original"] = null;
  if (data.original) {
    const bufferMin = bufferMinutes(readyAt, departs(data.original));
    original = { leg: data.original, bufferMin, verdict: verdictFor(bufferMin) };
  }

  // Options offered to an on-time passenger stay listed, however late they get,
  // so the screen shows what the delay costs. Missed ones sink to the bottom.
  const offered = routesFrom(data, onTimeAt).map((route) => rescore(route, readyAt));
  const seen = new Set(offered.map(routeId));
  const added = routesFrom(data, readyAt).filter((route) => !seen.has(routeId(route)));

  return {
    readyAt,
    original,
    routes: [...offered, ...added].sort(missedLast),
    road: roadOptions(data, readyAt, onTimeAt).sort((a, b) =>
      missedLast(
        a.kind === "road-train" ? a : {},
        b.kind === "road-train" ? b : {},
      ),
    ),
  };
}

function roadOptions(
  { road, fromJunction, query }: TripData,
  readyAt: number,
  onTimeAt: number,
): RoadOption[] {
  const options: RoadOption[] = [];

  if (road?.toJunction) {
    const { junction } = road;
    const onward = fromJunction.filter((y) => !junction || y.from === junction);
    const drive = road.toJunction.minutes * 60000;
    const junctionAt = readyAt + drive;
    const firstAfter = (at: number) =>
      onward
        .filter(
          (y) =>
            y.no !== query.train && bufferMinutes(at, departs(y)) >= MIN_RECOMMENDED_BUFFER,
        )
        .sort((a, b) => arrives(a) - arrives(b))[0];
    // With no later train, keep the one the delay cost, marked as such.
    const leg = firstAfter(junctionAt) ?? firstAfter(onTimeAt + drive);
    if (leg) {
      const bufferMin = bufferMinutes(junctionAt, departs(leg));
      options.push({
        kind: "road-train",
        road: road.toJunction,
        junctionAt,
        leg,
        bufferMin,
        verdict: verdictFor(bufferMin),
        arrivesAt: arrives(leg),
      });
    }
  }

  if (road?.toDestination) {
    const arrivesAt = readyAt + road.toDestination.minutes * 60000;
    options.push({ kind: "road", road: road.toDestination, arrivesAt });
  }
  return options;
}
