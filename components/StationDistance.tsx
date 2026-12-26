"use client";

import { useState } from "react";
import { arrivalIST } from "@/lib/geo";
import type { Station } from "@/lib/station-search";
import { distance, driveToStation } from "./drive";
import { duration } from "./format";
import { useT } from "./language";
import { rich } from "./Trans";

type State =
  | { step: "idle" }
  | { step: "busy" }
  | { step: "error"; message: string }
  | { step: "done"; km: number; minutes: number | null; accuracyKm: number };

/** Uses the phone's location to show how far the boarding station is. */
export function StationDistance({
  station,
  onArrival,
}: {
  station: Station;
  onArrival: (arrival: { date: string; at: string }) => void;
}) {
  const [state, setState] = useState<State>({ step: "idle" });
  const { t } = useT();

  async function measure() {
    setState({ step: "busy" });
    const drive = await driveToStation(station.code);
    setState(
      "error" in drive ? { step: "error", message: drive.error } : { step: "done", ...drive },
    );
  }

  const arrival = state.step === "done" && state.minutes !== null ? state.minutes : null;

  return (
    <div className="min-w-0 sm:col-span-2">
      <button
        type="button"
        onClick={measure}
        disabled={state.step === "busy"}
        className="min-h-11 w-full cursor-pointer rounded-md border-2 border-ink bg-paper px-3 font-semibold disabled:cursor-wait"
      >
        {state.step === "busy"
          ? t("Finding you…")
          : t("How far am I from {station}?", { station: station.name })}
      </button>
      <div role="status">
        {state.step === "error" && <p className="mt-2 text-sm font-semibold">{t(state.message, { station: station.name })}
        </p>}
        {state.step === "done" && (
          <div className="mt-2 rounded-md border-2 border-ink bg-paper p-3">
            <p className="font-display text-2xl font-bold">
              {arrival === null
                ? t("{distance} in a straight line", { distance: distance(state.km) })
                : t("{distance} by road, about {time} drive", {
                    distance: distance(state.km),
                    time: duration(arrival, t),
                  })}
            </p>
            {arrival === null && (
              <p className="text-sm">
                {t("Road distance is unavailable. The road is likely longer.")}
              </p>
            )}
            {state.accuracyKm > 1 && (
              <p className="text-sm">
                {t("Your location is only accurate to about {distance}.", {
                  distance: distance(state.accuracyKm),
                })}
              </p>
            )}
            {arrival !== null && (
              <button
                type="button"
                onClick={() => onArrival(arrivalIST(arrival))}
                className="mt-2 min-h-11 w-full cursor-pointer rounded-md bg-ink px-3 font-semibold text-paper"
              >
                {t("Leaving now: set my arrival time")}
              </button>
            )}
            <p className="mt-2 text-xs">
              {rich(t("Route by OSRM. Map data © {link}."), {
                link: (
                  <a
                    className="underline"
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noreferrer"
                  >
                    OpenStreetMap contributors
                  </a>
                ),
              })}
            </p>
          </div>
        )}
      </div>
      <p className="mt-1 text-xs">
        {t("Your location is sent to the OSRM map service only when you tap this.")}
      </p>
    </div>
  );
}
