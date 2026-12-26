"use client";

import { useState } from "react";
import type { Fares } from "@/lib/fares";
import type { Leg } from "@/lib/types";
import { useT } from "./language";

type State =
  | { step: "idle" | "busy" | "error" }
  | ({ step: "done" } & Fares);

/** Ticket prices for one train, asked for only when tapped. */
export function FareButton({ leg }: { leg: Leg }) {
  const [state, setState] = useState<State>({ step: "idle" });
  const { t } = useT();
  // Made-up trains have no price to look up.
  if (leg.source === "sample" || !/^\d{5}$/.test(leg.no)) return null;

  async function load() {
    setState({ step: "busy" });
    try {
      const query = new URLSearchParams({ train: leg.no, from: leg.from, to: leg.to });
      const res = await fetch(`/api/fare?${query}`);
      if (!res.ok) throw new Error();
      setState({ step: "done", ...((await res.json()) as Fares) });
    } catch {
      setState({ step: "error" });
    }
  }

  return (
    <div className="mt-2">
      {state.step !== "done" && (
        <button
          type="button"
          onClick={load}
          disabled={state.step === "busy"}
          className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-paper px-3 font-semibold text-ink disabled:cursor-wait"
        >
          {state.step === "busy" ? t("Checking price…") : t("Ticket price")}
        </button>
      )}
      <div role="status">
        {state.step === "error" && (
          <p className="mt-1 text-sm font-semibold">{t("The price is unavailable right now.")}</p>
        )}
        {state.step === "done" &&
          (state.fares.length ? (
            <>
              <ul className="flex flex-wrap gap-2" aria-label={t("Ticket price")}>
                {state.fares.map((fare) => (
                  <li key={fare.code} className="rounded-md border-2 border-ink bg-paper px-2 py-1 text-ink">
                    <span className="block text-xs">
                      {fare.code} · {fare.name}
                    </span>
                    <span className="font-display text-xl font-bold tabular-nums">
                      ₹{fare.rupees.toLocaleString("en-IN")}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs">
                {t("Per person, general quota. The price when you book can differ.")}
              </p>
            </>
          ) : (
            <p className="text-sm font-semibold">
              {t(
                state.unreserved
                  ? "Unreserved train, so there are no class prices. Buy a general ticket at the station."
                  : "No price found for this train.",
              )}
            </p>
          ))}
      </div>
    </div>
  );
}
