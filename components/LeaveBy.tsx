"use client";

import { useState } from "react";
import { leaveBy, type Catchable } from "@/lib/leave";
import { TIGHT_MIN } from "@/lib/verdict";
import { useNow, useTimes } from "./clock";
import { driveToStation } from "./drive";
import { duration, otherDay } from "./format";
import { useT } from "./language";

type State =
  | { step: "idle" | "busy" }
  | { step: "error"; message: string }
  | { step: "done"; minutes: number };

/** A countdown to the latest moment to set off, or to be at the station. */
export function LeaveBy({
  code,
  station,
  options,
  date,
}: {
  code: string;
  station: string;
  options: Catchable[]; // the trains still on offer, preferred first
  date: string;
}) {
  const now = useNow(); // 0 on the server
  const { timeIST } = useTimes();
  const { t, locale } = useT();
  const [state, setState] = useState<State>({ step: "idle" });
  const driveMin = state.step === "done" ? state.minutes : 0;
  if (!now || !leaveBy(options, 0, now)) return null;
  const next = leaveBy(options, driveMin, now);

  async function addDrive() {
    setState({ step: "busy" });
    const drive = await driveToStation(code);
    if ("error" in drive) setState({ step: "error", message: drive.error });
    else if (drive.minutes === null) {
      setState({ step: "error", message: "Road distance is unavailable. The road is likely longer." });
    } else setState({ step: "done", minutes: drive.minutes });
  }

  const day = next && otherDay(next.deadline, date, locale);
  const clock = next && `${timeIST(next.deadline)}${day ? ` ${t("on {day}", { day })}` : ""}`;
  const counted = state.step === "done";

  return (
    <div className="rounded-xl border-4 border-ink bg-signboard p-4">
      {next ? (
        <>
          <p className="font-display text-3xl font-bold">
            {t(counted ? "Leave within {time}" : "Be at {station} within {time}", {
              station,
              time: duration(Math.floor((next.deadline - now) / 60_000), t),
            })}
          </p>
          <p className="font-semibold">
            {t(counted ? "Leave by {time} to catch {train}." : "Be there by {time} to catch {train}.", {
              time: clock!,
              train: next.option.train,
            })}
          </p>
          <p className="text-sm">
            {counted && `${t("About {time} drive to {station}.", { time: duration(driveMin, t), station })} `}
            {t("This keeps {min} minutes to board.", { min: TIGHT_MIN })}
          </p>
        </>
      ) : (
        <p className="font-semibold">
          {t("You cannot drive to {station} in time for these trains. See the road options.", { station })}
        </p>
      )}
      {!counted && (
        <button
          type="button"
          onClick={addDrive}
          disabled={state.step === "busy"}
          className="mt-2 min-h-11 cursor-pointer rounded-md border-2 border-ink bg-paper px-3 font-semibold disabled:cursor-wait"
        >
          {state.step === "busy" ? t("Finding you…") : t("Count my drive too")}
        </button>
      )}
      <p role="status" className={state.step === "error" ? "mt-1 text-sm font-semibold" : "sr-only"}>
        {state.step === "error" && t(state.message, { station })}
      </p>
      {!counted && (
        <p className="mt-1 text-xs">
          {t("Your location is sent to the OSRM map service only when you tap this.")}
        </p>
      )}
    </div>
  );
}
