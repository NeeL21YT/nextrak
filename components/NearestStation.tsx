"use client";

import { useState } from "react";
import type { Station } from "@/lib/station-search";
import { canLocate, distance, locate, NEEDS_HTTPS, NO_PERMISSION } from "./drive";
import { useT } from "./language";

type Near = Station & { km: number };
type State =
  | { step: "idle" | "busy" }
  | { step: "error"; message: string }
  | { step: "done"; stations: Near[]; accuracyKm: number };

/** Fills "From" with the station closest to the phone. */
export function NearestStation({ onPick }: { onPick: (station: Station) => void }) {
  const [state, setState] = useState<State>({ step: "idle" });
  const { t } = useT();

  async function find() {
    const fail = (message: string) => setState({ step: "error", message });
    if (!canLocate()) return fail(NEEDS_HTTPS);
    setState({ step: "busy" });

    let here: GeolocationPosition;
    try {
      here = await locate();
    } catch {
      return fail(NO_PERMISSION);
    }

    try {
      const res = await fetch("/api/stations/nearest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: here.coords.latitude, lng: here.coords.longitude }),
      });
      const { stations } = (await res.json()) as { stations: Near[] };
      if (!res.ok || !stations.length) throw new Error();
      onPick(stations[0]);
      setState({ step: "done", stations, accuracyKm: here.coords.accuracy / 1000 });
    } catch {
      fail("We could not find a station near you.");
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={find}
        disabled={state.step === "busy"}
        className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-paper px-3 text-sm font-semibold disabled:cursor-wait"
      >
        {state.step === "busy" ? t("Finding you…") : t("Use my nearest station")}
      </button>
      <div role="status" className="text-sm">
        {state.step === "error" && <p className="mt-1 font-semibold">{t(state.message)}</p>}
        {state.step === "done" && (
          <>
            <p className="mt-1">{t("Not this one? Pick another nearby:")}</p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {state.stations.map((station) => (
                <li key={station.code}>
                  <button
                    type="button"
                    onClick={() => onPick(station)}
                    className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-paper px-2 text-start"
                  >
                    <span className="font-semibold">{station.name}</span>
                    <span className="block text-xs">
                      {t("{distance} in a straight line", { distance: distance(station.km) })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {state.accuracyKm > 1 && (
              <p className="mt-1">
                {t("Your location is only accurate to about {distance}.", {
                  distance: distance(state.accuracyKm),
                })}
              </p>
            )}
          </>
        )}
      </div>
      <p className="mt-1 text-xs">
        {t("Your location is sent to Nextrak only when you tap this, and is not saved.")}
      </p>
    </div>
  );
}
