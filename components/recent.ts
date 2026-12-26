/** The last few trips searched, kept in this browser only. */
import { useSyncExternalStore } from "react";

export type RecentTrip = { from: string; to: string; train: string; fromName: string; toName: string };

const KEY = "nextrak:recent";
const KEEP = 4;
const NONE: RecentTrip[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string; trips: RecentTrip[] } | undefined;

/** Newest first, with no trip twice. */
export const withTrip = (trips: RecentTrip[], trip: RecentTrip) =>
  [
    trip,
    ...trips.filter((t) => t.from !== trip.from || t.to !== trip.to || t.train !== trip.train),
  ].slice(0, KEEP);

/** Anything unexpected in storage is ignored. */
export function parseTrips(raw: string): RecentTrip[] {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list)
      ? list.filter((t) =>
          [t?.from, t?.to, t?.train, t?.fromName, t?.toName].every((v) => typeof v === "string"),
        )
      : NONE;
  } catch {
    return NONE;
  }
}

function read() {
  let raw = "";
  try {
    raw = localStorage.getItem(KEY) ?? "";
  } catch {
    // Storage is blocked: no history.
  }
  // The same array while nothing changed, as React requires.
  if (cache?.raw !== raw) cache = { raw, trips: parseTrips(raw) };
  return cache.trips;
}

function write(trips: RecentTrip[]) {
  try {
    if (trips.length) localStorage.setItem(KEY, JSON.stringify(trips));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: nothing is kept.
  }
  listeners.forEach((tell) => tell());
}

export const rememberTrip = (trip: RecentTrip) => write(withTrip(read(), trip));
export const forgetTrips = () => write(NONE);

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}

export const useRecentTrips = () => useSyncExternalStore(subscribe, read, () => NONE);
