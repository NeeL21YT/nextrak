export const STATIONS = {
  ULG: "Udalguri",
  RNY: "Rangiya",
  GHY: "Guwahati",
  KYQ: "Kamakhya",
  RPAN: "Rangapara North",
} as const;

export type StationCode = keyof typeof STATIONS;

export const JUNCTION: StationCode = "RNY";

/** Stations that count as reaching the destination. */
export const ALTERNATES: Record<string, string[]> = {
  GHY: ["GHY", "KYQ"],
};

/**
 * True if both ends are built-in stations where a change at Rangiya makes sense.
 * Other stations are checked by distance (see nearJunction).
 */
export const searchesJunction = (from: string, to: string) =>
  from in STATIONS &&
  to in STATIONS &&
  from !== JUNCTION &&
  !(ALTERNATES[to] ?? [to]).includes(JUNCTION);

const looked: Record<string, string> = {};

/** Remember names of stations outside the built-in list. */
export const addStationNames = (names: Record<string, string> = {}) =>
  void Object.assign(looked, names);

export const stationName = (code: string) =>
  (STATIONS as Record<string, string>)[code] ?? looked[code] ?? code;
