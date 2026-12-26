/** When the passenger has to set off. Pure. */
import { TIGHT_MIN } from "./verdict";

export type Catchable = { train: string; station: string; departs: number }; // departs: epoch ms

/**
 * The first train that can still be boarded after `driveMin` of driving, with
 * the latest moment to set off. Options are tried in the order given.
 */
export function leaveBy<Option extends Catchable>(options: Option[], driveMin: number, now: number) {
  for (const option of options) {
    const deadline = option.departs - (TIGHT_MIN + driveMin) * 60_000;
    if (deadline > now) return { option, deadline };
  }
  return null;
}
