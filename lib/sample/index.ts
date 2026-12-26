import { ALTERNATES, JUNCTION, searchesJunction } from "../stations";
import type { Leg, TripData, TripQuery } from "../types";
import { addDays, istDateTime, weekday } from "./dates";
import { SAMPLE_TRAINS, type SampleTrain } from "./timetable";

/** The leg that leaves `from` on `date`, or null if the train does not run then. */
function legOn(t: SampleTrain, date: string): Leg | null {
  if (!t.runDays.includes(weekday(addDays(date, -t.depDay)))) return null;
  return {
    no: t.no,
    name: t.name,
    from: t.from,
    to: t.to,
    dep: istDateTime(date, t.dep),
    arr: istDateTime(addDays(date, t.arrDay - t.depDay), t.arr),
    delayMin: t.delayMin,
    source: "sample",
  };
}

/** Offline TripData for the requested date. Unknown routes give empty lists. */
export function sampleTripData(query: TripQuery, notice?: string): TripData {
  const { from, to, date } = query;
  const destinations = ALTERNATES[to] ?? [to];
  const legs = (origin: string, ends: string[], dates: string[]) =>
    dates.flatMap((day) =>
      SAMPLE_TRAINS.filter((t) => t.from === origin && ends.includes(t.to)).flatMap(
        (t) => legOn(t, day) ?? [],
      ),
    );

  const tomorrow = addDays(date, 1);
  // Late in the evening the delay slider can push the passenger past midnight.
  const firstDates = query.at >= "21:00" ? [date, tomorrow] : [date];
  const viaJunction = searchesJunction(from, to);

  return {
    query,
    original: legs(from, [to], [date]).find((leg) => leg.no === query.train) ?? null,
    direct: legs(from, destinations, firstDates),
    toJunction: viaJunction ? legs(from, [JUNCTION], firstDates) : [],
    // Tomorrow too: a connection can fall after midnight.
    fromJunction: viaJunction ? legs(JUNCTION, destinations, [date, tomorrow]) : [],
    source: "sample",
    updatedAt: new Date().toISOString(),
    ...(notice ? { notice } : {}),
  };
}
