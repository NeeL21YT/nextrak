"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MIN_RECOMMENDED_BUFFER, planTrip } from "@/lib/search";
import { addStationNames, stationName } from "@/lib/stations";
import type { TripData, TripPlan, TripQuery } from "@/lib/types";
import { DelaySlider } from "./DelaySlider";
import { useNow, useTimes } from "./clock";
import { dateLabel, departureState, duration, expected, trainDelay } from "./format";
import { GapLine } from "./GapLine";
import { RoadOptions } from "./RoadOptions";
import { RouteList } from "./RouteList";
import { VERDICT_STYLE, VERDICT_WORD } from "./VerdictBadge";

const KEYS = ["from", "to", "train", "date", "at"] as const;

const button =
  "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-md border-2 border-ink px-4 font-display text-xl font-bold uppercase tracking-wide";

export function TripResult() {
  const params = useSearchParams();
  const query = Object.fromEntries(
    KEYS.map((key) => [key, params.get(key)?.trim() ?? ""]),
  ) as TripQuery;

  // The train number is optional.
  if (KEYS.some((key) => key !== "train" && !query[key])) {
    return (
      <Problem
        title="This link is missing some trip details."
        detail="Start a new search to see your options."
      />
    );
  }

  // A new query is a new trip: the key resets the data and the slider.
  const search = new URLSearchParams(query).toString();
  return <Trip key={search} query={query} search={search} />;
}

type Result = { data: TripData } | { error: string; retry: boolean };

/** Fetches once. Slider moves only recompute the plan. */
function Trip({ query, search }: { query: TripQuery; search: string }) {
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    // Already loaded. Effects run again when Next.js re-shows a preserved page.
    if (result) return;

    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 20_000);
    const failed: Result = {
      error: "We could not load train times. Check your connection and try again.",
      retry: true,
    };

    (async () => {
      let next: Result = failed;
      try {
        const response = await fetch(`/api/routes?${search}`, {
          signal: controller.signal,
        });
        const body = await response.json();
        if (response.ok) {
          addStationNames((body as TripData).names);
          next = { data: body as TripData };
        } else if (response.status === 400 && typeof body.error === "string") {
          next = { error: body.error, retry: false };
        }
      } catch {
        // Network error, timeout or a reply that is not JSON.
      }
      if (active) setResult(next);
    })();

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [search, result]);

  if (!result) return <TripLoading />;
  if ("error" in result) {
    return (
      <Problem
        title="We could not show your options."
        detail={result.error}
        onRetry={result.retry ? () => setResult(null) : undefined}
      />
    );
  }
  return <Plan data={result.data} query={query} />;
}

function Plan({ data, query }: { data: TripData; query: TripQuery }) {
  const { stampIST } = useTimes();
  const [delayMin, setDelayMin] = useState(0);
  const plan = useMemo(() => planTrip(data, delayMin), [data, delayMin]);
  const { original, routes, road, readyAt } = plan;
  const legs = [
    data.original,
    ...data.direct,
    ...data.toJunction,
    ...data.fromJunction,
  ];
  const sample = data.source === "sample" || legs.some((leg) => leg?.source === "sample");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold leading-none">
          {stationName(query.from)} to {stationName(query.to)}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p>{dateLabel(query.date)}, times in IST</p>
          <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline">
            Change search
          </Link>
        </div>
      </div>

      {data.notice && (
        <p role="status" className="rounded-md border-2 border-ink bg-signboard px-3 py-2 font-semibold">
          {data.notice}
        </p>
      )}

      {original ? (
        <>
          <OriginalVerdict original={original} readyAt={readyAt} />
          <GapLine
            leg={original.leg}
            readyAt={readyAt}
            bufferMin={original.bufferMin}
            verdict={original.verdict}
            // The buffer with no delay, so the scale holds still as the slider moves.
            scaleMin={original.bufferMin + delayMin}
            date={query.date}
          />
        </>
      ) : query.train ? (
        <div className="rounded-xl border-4 border-ink p-4">
          <h2 className="font-display text-3xl font-bold">Your train was not found</h2>
          <p className="mt-1">
            We have no train {query.train} from {stationName(query.from)} to{" "}
            {stationName(query.to)} on {dateLabel(query.date)}. Check the number and the day it
            runs, or look at the options below.
          </p>
        </div>
      ) : null}

      <DelaySlider value={delayMin} onChange={setDelayMin} readyAt={readyAt} />

      <Options routes={routes} query={query} />

      <RoadOptions options={road} query={query} readyAt={readyAt} />

      <div className="border-t-2 border-ink pt-3 text-sm">
        <p className="font-semibold">
          {sample
            ? "Source: sample data. These are made-up sample times, not a real timetable."
            : data.provider === "RailCore"
              ? "Source: RailCore timetable, without live delays."
              : "Source: live train data."}
        </p>
        <p>Last updated {stampIST(data.updatedAt)}.</p>
        <p>
          Check{" "}
          <a
            href="https://enquiry.indianrail.gov.in/mntes/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block py-3 font-semibold underline"
          >
            NTES (National Train Enquiry System)
          </a>{" "}
          before you travel.
        </p>
      </div>
    </div>
  );
}

function OriginalVerdict({
  original: { leg, bufferMin, verdict },
  readyAt,
}: {
  original: NonNullable<TripPlan["original"]>;
  readyAt: number;
}) {
  const { timeIST } = useTimes();
  const departs = expected(leg.dep, leg.delayMin);
  const state = departureState(leg.departed, departs, useNow());
  const gone = state !== "expected";
  const leaves = { left: "left", due: "was due to leave", expected: "leaves" }[state];
  const margin =
    bufferMin < 0
      ? `It ${leaves} ${duration(bufferMin)} before you get there.`
      : verdict === "missed"
        ? `Only ${duration(bufferMin)} before it ${leaves}. That is not enough to board.`
        : gone
          ? `You would have had ${duration(bufferMin)} to spare.`
          : `You have ${duration(bufferMin)} to spare.`;

  return (
    <div aria-live="polite" className={`rounded-xl border-4 p-4 ${VERDICT_STYLE[verdict]}`}>
      <p className="font-semibold">
        Your train: {leg.no} {leg.name}
      </p>
      <h2 className="font-display text-6xl font-bold uppercase leading-none">
        {VERDICT_WORD[verdict]}
      </h2>
      <p className="mt-2 text-lg">{margin}</p>
      <p>
        {{ left: "Left", due: "Was due to leave", expected: "Expected to leave" }[state]}{" "}
        {stationName(leg.from)} at {timeIST(departs)}. You get there at{" "}
        {timeIST(readyAt)}.
      </p>
      {leg.delayMin !== 0 && (
        <p className="mt-1 font-semibold">
          {state === "left" && leg.delayMin > 0
            ? `Left ${duration(leg.delayMin)} late`
            : trainDelay(leg.delayMin)}
          . Scheduled {timeIST(Date.parse(leg.dep))}.
        </p>
      )}
    </div>
  );
}

function Options({ routes, query }: { routes: TripPlan["routes"]; query: TripQuery }) {
  return (
    <section aria-labelledby="options">
      <h2 id="options" className="font-display text-3xl font-bold">
        How you can still get there
      </h2>
      <p className="mb-3 text-sm">
        {query.train ? "Other trains" : "Trains"} with at least {MIN_RECOMMENDED_BUFFER} minutes to
        board or change. If the slider makes you too late for one, it moves to the bottom, marked.
      </p>
      {routes.length ? (
        <RouteList routes={routes} query={query} />
      ) : (
        <p role="status" className="rounded-xl border-4 border-ink p-4 text-lg font-semibold">
          No train found for today. Check road options.
        </p>
      )}
    </section>
  );
}

export function TripLoading() {
  return (
    <div role="status" className="py-10 text-center">
      <p className="font-display text-3xl font-bold">Checking trains…</p>
      <div
        aria-hidden="true"
        className="track mx-auto mt-4 h-8 max-w-xs animate-pulse motion-reduce:animate-none"
      />
    </div>
  );
}

function Problem({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-xl border-4 border-missed p-4">
      <h1 className="font-display text-3xl font-bold">{title}</h1>
      <p className="mt-2 break-words">{detail}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className={`${button} bg-ink text-white`}>
            Try again
          </button>
        )}
        <Link href="/" className={button}>
          Back to search
        </Link>
      </div>
    </div>
  );
}
