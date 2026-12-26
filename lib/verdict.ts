import type { Verdict } from "./types";

export const SAFE_MIN = 45;
export const TIGHT_MIN = 15;

/** Minutes from expected arrival to the next departure (both epoch ms). */
export const bufferMinutes = (expectedArrival: number, nextDeparture: number) =>
  (nextDeparture - expectedArrival) / 60000;

export const verdictFor = (bufferMin: number): Verdict =>
  bufferMin >= SAFE_MIN ? "safe" : bufferMin >= TIGHT_MIN ? "tight" : "missed";
