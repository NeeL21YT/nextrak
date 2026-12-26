"use client";

import { useState } from "react";
import { arrivalIST, roadRoute, straightLineKm, type Point } from "@/lib/geo";
import type { Station } from "@/lib/station-search";

type State =
  | { step: "idle" }
  | { step: "busy" }
  | { step: "error"; message: string }
  | { step: "done"; km: number; minutes: number | null; accuracyKm: number };

const locate = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 60000,
    }),
  );

const distance = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
const travel = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** Uses the phone's location to show how far the boarding station is. */
export function StationDistance({
  station,
  onArrival,
}: {
  station: Station;
  onArrival: (arrival: { date: string; at: string }) => void;
}) {
  const [state, setState] = useState<State>({ step: "idle" });

  async function measure() {
    const fail = (message: string) => setState({ step: "error", message });
    if (!window.isSecureContext || !navigator.geolocation) {
      return fail("Location needs a secure (https) address.");
    }
    setState({ step: "busy" });

    let here: GeolocationPosition;
    try {
      here = await locate();
    } catch {
      return fail("We could not get your location. Check the location permission.");
    }

    let there: Point;
    try {
      const res = await fetch(`/api/stations/location?code=${station.code}`);
      if (!res.ok) throw new Error();
      there = await res.json();
    } catch {
      return fail(`We do not have a location for ${station.name} right now.`);
    }

    const me = { lat: here.coords.latitude, lng: here.coords.longitude };
    const road = await roadRoute(me, there);
    setState({
      step: "done",
      km: road?.km ?? straightLineKm(me, there),
      minutes: road?.minutes ?? null,
      accuracyKm: here.coords.accuracy / 1000,
    });
  }

  const arrival = state.step === "done" && state.minutes !== null ? state.minutes : null;

  return (
    <div className="min-w-0 sm:col-span-2">
      <button
        type="button"
        onClick={measure}
        disabled={state.step === "busy"}
        className="min-h-11 w-full cursor-pointer rounded-md border-2 border-ink bg-white px-3 font-semibold disabled:cursor-wait"
      >
        {state.step === "busy" ? "Finding you…" : `How far am I from ${station.name}?`}
      </button>
      <div role="status">
        {state.step === "error" && <p className="mt-2 text-sm font-semibold">{state.message}</p>}
        {state.step === "done" && (
          <div className="mt-2 rounded-md border-2 border-ink bg-white p-3">
            <p className="font-display text-2xl font-bold">
              {arrival === null
                ? `${distance(state.km)} in a straight line`
                : `${distance(state.km)} by road, about ${travel(arrival)} drive`}
            </p>
            {arrival === null && (
              <p className="text-sm">Road distance is unavailable. The road is likely longer.</p>
            )}
            {state.accuracyKm > 1 && (
              <p className="text-sm">
                Your location is only accurate to about {distance(state.accuracyKm)}.
              </p>
            )}
            {arrival !== null && (
              <button
                type="button"
                onClick={() => onArrival(arrivalIST(arrival))}
                className="mt-2 min-h-11 w-full cursor-pointer rounded-md bg-ink px-3 font-semibold text-white"
              >
                Leaving now: set my arrival time
              </button>
            )}
            <p className="mt-2 text-xs">
              Route by OSRM. Map data ©{" "}
              <a
                className="underline"
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap contributors
              </a>
              .
            </p>
          </div>
        )}
      </div>
      <p className="mt-1 text-xs">
        Your location is sent to the OSRM map service only when you tap this.
      </p>
    </div>
  );
}
