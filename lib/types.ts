/** Shared contract between the data layer (lib, app/api) and the UI. */

export type Source = "live" | "sample";

export type Leg = {
  no: string;
  name: string;
  from: string; // station code
  to: string; // station code
  dep: string; // scheduled, ISO date-time with +05:30
  arr: string; // scheduled, ISO date-time with +05:30
  delayMin: number; // the train's own delay; add to dep/arr for expected times
  departed?: boolean; // live data has seen it leave `from`
  source: Source;
};

export type Verdict = "safe" | "tight" | "missed";

export type RoadLeg = {
  km: number;
  minutes: number; // driving only
  source: "osrm" | "estimate";
};

export type TripQuery = {
  from: string;
  to: string;
  train: string; // empty when the passenger gives none
  date: string; // YYYY-MM-DD, the day the passenger boards at `from`
  at: string; // HH:MM IST, when the passenger expects to be at `from`
};

/** Returned by GET /api/routes. Every leg is already filtered by running day. */
export type TripData = {
  query: TripQuery;
  original: Leg | null; // the chosen train, from `from` to `to`
  direct: Leg[]; // from `from` to `to` or a destination alternate
  toJunction: Leg[]; // from `from` to the junction
  fromJunction: Leg[]; // from the junction to `to` or a destination alternate
  source: Source;
  provider?: "RailRadar" | "RailCore"; // for live data
  updatedAt: string; // ISO date-time
  notice?: string; // e.g. "Live data unavailable. Showing sample times."
  names?: Record<string, string>; // names for the searched station codes
  // Driving from `from`. `junction` is where `toJunction` leads.
  road?: { toDestination?: RoadLeg; toJunction?: RoadLeg; junction?: string };
};

export type RouteOption = {
  kind: "direct" | "split";
  legs: Leg[]; // 1 for direct, 2 for split
  boardBufferMin: number; // passenger's arrival to the first departure
  connectBufferMin?: number; // split only: first arrival to second departure
  verdict: Verdict; // from the smallest buffer
};

/** Leaving `from` by road at `readyAt`. */
export type RoadOption =
  | { kind: "road"; road: RoadLeg; arrivesAt: number }
  | {
      kind: "road-train";
      road: RoadLeg;
      junctionAt: number; // epoch ms
      leg: Leg; // the train from the junction
      bufferMin: number;
      verdict: Verdict;
      arrivesAt: number;
    };

export type TripPlan = {
  readyAt: number; // epoch ms: `at` plus the simulated delay
  original: { leg: Leg; bufferMin: number; verdict: Verdict } | null;
  routes: RouteOption[]; // at most 3: direct first, then split
  road: RoadOption[]; // road then train first, then road all the way
};
