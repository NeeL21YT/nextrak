/** Server-only road distance and time between two stations. */
import "server-only";
import { cacheLife } from "next/cache";
import { roadRoute } from "./geo";
import { stationPoint } from "./station-data";
import type { RoadLeg } from "./types";

/**
 * Used when the map service cannot be reached, so the demo works offline.
 * Taken from OSRM on Dec 26, 2026. Not checked against a real journey.
 */
const ESTIMATES: Record<string, { km: number; minutes: number }> = {
  "ULG-RNY": { km: 100, minutes: 81 },
  "ULG-GHY": { km: 105, minutes: 87 },
};
/** Beyond this, going by road is not a useful backup for a missed train. */
const MAX_ROAD_KM = 300;

async function fetchRoad(from: string, to: string) {
  "use cache";
  cacheLife("weeks");

  const [a, b] = await Promise.all([stationPoint(from), stationPoint(to)]);
  const road = a && b ? await roadRoute(a, b) : null;
  // Thrown, so that a failure is not cached.
  if (!road) throw new Error("Road route unavailable");
  return road;
}

export async function roadLeg(from: string, to: string): Promise<RoadLeg | undefined> {
  try {
    const road = await fetchRoad(from, to);
    return road.km <= MAX_ROAD_KM ? { ...road, source: "osrm" } : undefined;
  } catch {
    const estimate = ESTIMATES[`${from}-${to}`];
    return estimate && { ...estimate, source: "estimate" };
  }
}
