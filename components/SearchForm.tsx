"use client";

import Form from "next/form";
import { useState, useSyncExternalStore } from "react";
import { demoQuery, nowIST, prefillTime, todayIST } from "@/lib/demo";
import { addDays } from "@/lib/sample/dates";
import { stationName } from "@/lib/stations";
import { useTimes } from "./clock";
import { useT } from "./language";
import { NearestStation } from "./NearestStation";
import { RecentTrips } from "./RecentTrips";
import { StationDistance } from "./StationDistance";
import { StationPicker } from "./StationPicker";
import { TellUs, type Told } from "./TellUs";
import { TrainPicker } from "./TrainPicker";
import type { Station } from "@/lib/station-search";

const DEMO = demoQuery("");
const station = (code: string) => ({ code, name: stationName(code) });

// Re-read the clock while the page stays open.
const subscribe = (tick: () => void) => {
  const timer = setInterval(tick, 15_000);
  return () => clearInterval(timer);
};
// Empty on the server, so "today" is never frozen into the prerendered page.
const serverClock = () => "";

const field =
  "block h-12 w-full min-w-0 rounded-md border-2 border-ink bg-paper px-3 text-ink";
const bigField = `${field} font-display text-2xl font-semibold`;
const label = "mb-1 block text-sm font-semibold";

export function SearchForm() {
  const { timeIST } = useTimes();
  const { t } = useT();
  const today = useSyncExternalStore(subscribe, todayIST, serverClock);
  const now = useSyncExternalStore(subscribe, nowIST, serverClock);
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [train, setTrain] = useState("");
  const [demoNote, setDemoNote] = useState("");
  const [demoRuns, setDemoRuns] = useState(0);
  const [pickedAt, setPickedAt] = useState<string | null>(null);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const date = pickedDate ?? today;
  // Only today has times that have already passed.
  const earliest = date && date === today ? now : undefined;
  // Today starts at the next 5 minutes; another day waits for the passenger.
  const at = pickedAt ?? (earliest ? prefillTime("00:00", earliest) : "");
  const timePassed = !!earliest && !!at && at < earliest;
  const sameStation = !!from && from.code === to?.code;

  /** The demo needs 06:00, before its train leaves, so it may have to be tomorrow. */
  function fillDemo() {
    const passed = now > DEMO.at;
    setFrom(station(DEMO.from));
    setTo(station(DEMO.to));
    setTrain(DEMO.train);
    setDemoRuns((n) => n + 1);
    setPickedDate(passed ? addDays(today, 1) : today);
    setPickedAt(DEMO.at);
    setDemoNote(
      passed
        ? "Demo trip filled in for tomorrow, because today's 06:00 has passed."
        : "Demo trip filled in for today.",
    );
  }

  /** What Gemini read from the passenger's words. They check it, then search. */
  function fillTold(told: Told) {
    if (told.from) setFrom(told.from);
    if (told.to) setTo(told.to);
    setTrain(told.train);
    setDemoRuns((n) => n + 1);
    setPickedDate(told.date || null);
    setPickedAt(told.time || null);
    setDemoNote("");
  }

  return (
    <>
      <TellUs onTold={fillTold} />
      <Form
        action="/trip"
        onSubmit={(event) => {
          if (sameStation) event.preventDefault();
        }}
        className="rounded-xl border-4 border-ink bg-signboard p-4 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="min-w-0 flex-1 basis-48 text-sm font-semibold">
            {t(demoNote || "Enter your trip, or see how it works.")}
          </p>
          <button
            type="button"
            onClick={fillDemo}
            className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-paper px-3 font-semibold"
          >
            {t("Try the demo")}
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <StationPicker name="from" title={t("From")} value={from} onChange={setFrom} />
            <NearestStation onPick={setFrom} />
          </div>
          <StationPicker
            name="to"
            title={t("To")}
            value={to}
            onChange={setTo}
            invalid={sameStation}
          />
          {from && (
            <StationDistance
              key={from.code}
              station={from}
              onArrival={(arrival) => {
                setPickedDate(arrival.date);
                setPickedAt(arrival.at);
              }}
            />
          )}
          <TrainPicker
            // Remounted by the demo button, to drop anything half typed.
            key={demoRuns}
            value={train}
            onChange={setTrain}
            from={from?.code}
            to={to?.code}
            date={date}
          />
          <div className="min-w-0">
            <label className={label} htmlFor="date">
              {t("Travel date")}
            </label>
            <input
              id="date"
              name="date"
              type="date"
              // Past dates are greyed out in the picker and rejected if typed.
              min={today || undefined}
              className={`${bigField} appearance-none`}
              value={date}
              onChange={(event) => setPickedDate(event.target.value)}
              required
            />
          </div>
          <div className="min-w-0">
            <label className={label} htmlFor="at">
              {t("I can be at the station by (IST)")}
            </label>
            <input
              id="at"
              name="at"
              type="time"
              className={`${bigField} appearance-none`}
              value={at}
              min={earliest}
              onChange={(event) => setPickedAt(event.target.value)}
              aria-invalid={timePassed || undefined}
              aria-describedby={timePassed ? "time-passed" : undefined}
              required
            />
            {timePassed && (
              <p id="time-passed" role="alert" className="mt-1 text-sm font-semibold">
                {t("That time has passed. Choose {time} or later.", {
                  time: timeIST(Date.parse(`${date}T${earliest}:00+05:30`)),
                })}
              </p>
            )}
          </div>
        </div>
        {sameStation && (
          <p
            id="same-station"
            role="alert"
            className="mt-4 rounded-md bg-missed px-3 py-2 font-semibold text-white"
          >
            {t("Choose two different stations.")}
          </p>
        )}
        <button
          type="submit"
          className="mt-5 min-h-14 w-full cursor-pointer rounded-md bg-ink px-4 font-display text-2xl font-bold uppercase tracking-wide text-paper"
        >
          {t("Find my options")}
        </button>
      </Form>
    <RecentTrips date={today} at={today && prefillTime("00:00", now)} />
    </>
  );
}
