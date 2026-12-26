/** How far the passenger is from a station, from the phone's location. */
import { roadRoute, straightLineKm, type Point } from "@/lib/geo";

export const locate = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 60000,
    }),
  );

/** The sentences shown when it cannot be done. `{station}` is filled by the caller. */
export const NEEDS_HTTPS = "Location needs a secure (https) address.";
export const NO_PERMISSION = "We could not get your location. Check the location permission.";
export const NO_STATION_POINT = "We do not have a location for {station} right now.";

export const canLocate = () => window.isSecureContext && !!navigator.geolocation;

export type Drive = { km: number; minutes: number | null; accuracyKm: number };

export async function driveToStation(code: string): Promise<Drive | { error: string }> {
  if (!canLocate()) return { error: NEEDS_HTTPS };

  let here: GeolocationPosition;
  try {
    here = await locate();
  } catch {
    return { error: NO_PERMISSION };
  }

  let there: Point;
  try {
    const res = await fetch(`/api/stations/location?code=${code}`);
    if (!res.ok) throw new Error();
    there = await res.json();
  } catch {
    return { error: NO_STATION_POINT };
  }

  const me = { lat: here.coords.latitude, lng: here.coords.longitude };
  const road = await roadRoute(me, there);
  return {
    km: road?.km ?? straightLineKm(me, there),
    minutes: road?.minutes ?? null,
    accuracyKm: here.coords.accuracy / 1000,
  };
}

export const distance = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
