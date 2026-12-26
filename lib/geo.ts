/** Distance from the passenger to a station. Safe to use in the browser. */

export type Point = { lat: number; lng: number };

/** Straight-line (great-circle) distance in kilometers. */
export function straightLineKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Driving distance and time from OSRM's public server (OpenStreetMap data).
 * Returns null if it cannot answer. The two points are sent to that server.
 */
export async function roadRoute(a: Point, b: Point) {
  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`,
      { signal: AbortSignal.timeout(8000) },
    );
    const body = await res.json();
    const route = body?.code === "Ok" ? body.routes?.[0] : undefined;
    if (typeof route?.distance !== "number" || typeof route?.duration !== "number") return null;
    return { km: route.distance / 1000, minutes: Math.ceil(route.duration / 60) };
  } catch {
    return null;
  }
}

/** IST date and time `minutes` from `now`, rounded up to the next 5 minutes. */
export function arrivalIST(minutes: number, now = Date.now()) {
  const step = 5 * 60000;
  const ms = Math.ceil((now + minutes * 60000) / step) * step;
  const shifted = new Date(ms + 330 * 60000).toISOString();
  return { date: shifted.slice(0, 10), at: shifted.slice(11, 16) };
}
