"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MIN_RECOMMENDED_BUFFER, planTrip } from "@/lib/search";
import { addStationNames, stationName } from "@/lib/stations";
import type { TripData, TripPlan, TripQuery } from "@/lib/types";
import { DelaySlider } from "./DelaySlider";
import { FareButton } from "./FareButton";
import { useNow, useTimes } from "./clock";
import { dateLabel, departureState, duration, expected, trainDelay } from "./format";
import { GapLine } from "./GapLine";
import { LeaveBy } from "./LeaveBy";
import { rememberTrip } from "./recent";
import { useT } from "./language";
import { RoadOptions } from "./RoadOptions";
import { RouteList } from "./RouteList";
import { rich } from "./Trans";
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
          const { from, to, train } = (body as TripData).query;
          rememberTrip({ from, to, train, fromName: stationName(from), toName: stationName(to) });
          next = { data: body as TripData };
        } else if (response.status === 429) {
          next = { error: "Too many searches. Please wait a little and try again.", retry: true };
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
  const { t, locale } = useT();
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
          {t("{from} to {to}", { from: stationName(query.from), to: stationName(query.to) })}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p>{t("{date}, times in IST", { date: dateLabel(query.date, locale) })}</p>
          <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline">
            {t("Change search")}
          </Link>
        </div>
      </div>

      {data.notice && (
        <p role="status" className="rounded-md border-2 border-ink bg-signboard px-3 py-2 font-semibold">
          {t(data.notice)}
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
          <h2 className="font-display text-3xl font-bold">{t("Your train was not found")}</h2>
          <p className="mt-1">
            {t(
              "We have no train {train} from {from} to {to} on {date}. Check the number and the day it runs, or look at the options below.",
              {
                train: query.train,
                from: stationName(query.from),
                to: stationName(query.to),
                date: dateLabel(query.date, locale),
              },
            )}
          </p>
        </div>
      ) : null}

      <LeaveBy
        code={query.from}
        station={stationName(query.from)}
        date={query.date}
        options={[
          ...(original && original.verdict !== "missed" ? [original.leg] : []),
          ...routes.filter((route) => route.verdict !== "missed").map((route) => route.legs[0]),
        ].map((leg) => ({
          train: `${leg.no} ${leg.name}`,
          station: stationName(leg.from),
          departs: expected(leg.dep, leg.delayMin),
        }))}
      />

      <DelaySlider value={delayMin} onChange={setDelayMin} readyAt={readyAt} />

      <Options routes={routes} query={query} />

      <RoadOptions options={road} query={query} readyAt={readyAt} />

      <a
        href="tel:139"
        className="flex min-h-12 items-center justify-center rounded-md border-2 border-ink px-4 font-display text-xl font-bold uppercase tracking-wide"
      >
        {t("Call railway helpline 139")}
      </a>

      <div className="border-t-2 border-ink pt-3 text-sm">
        <p className="font-semibold">
          {t(
            sample
              ? "Source: sample data. These are made-up sample times, not a real timetable."
              : data.provider === "RailCore"
                ? "Source: RailCore timetable, without live delays."
                : "Source: live train data.",
          )}
        </p>
        <p>{t("Last updated {time}.", { time: stampIST(data.updatedAt, locale) })}</p>
        <p>
          {rich(t("Check {link} before you travel."), {
            link: (
              <a
                href="https://enquiry.indianrail.gov.in/mntes/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block py-3 font-semibold underline"
              >
                NTES (National Train Enquiry System)
              </a>
            ),
          })}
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
  const { t } = useT();
  const departs = expected(leg.dep, leg.delayMin);
  const state = departureState(leg.departed, departs, useNow());
  const gone = state !== "expected";
  const margin = t(
    bufferMin < 0
      ? {
          left: "It left {time} before you get there.",
          due: "It was due to leave {time} before you get there.",
          expected: "It leaves {time} before you get there.",
        }[state]
      : verdict === "missed"
        ? {
            left: "Only {time} before it left. That is not enough to board.",
            due: "Only {time} before it was due to leave. That is not enough to board.",
            expected: "Only {time} before it leaves. That is not enough to board.",
          }[state]
        : gone
          ? "You would have had {time} to spare."
          : "You have {time} to spare.",
    { time: duration(bufferMin, t) },
  );

  return (
    <div aria-live="polite" className={`rounded-xl border-4 p-4 ${VERDICT_STYLE[verdict]}`}>
      <p className="font-semibold">
        {t("Your train: {train}", { train: `${leg.no} ${leg.name}` })}
      </p>
      <h2 className="font-display text-6xl font-bold uppercase leading-none">
        {t(VERDICT_WORD[verdict])}
      </h2>
      <p className="mt-2 text-lg">{margin}</p>
      <p>
        {t(
          {
            left: "Left {station} at {time}.",
            due: "Was due to leave {station} at {time}.",
            expected: "Expected to leave {station} at {time}.",
          }[state],
          { station: stationName(leg.from), time: timeIST(departs) },
        )}{" "}
        {t("You get there at {time}.", { time: timeIST(readyAt) })}
      </p>
      {leg.delayMin !== 0 && (
        <p className="mt-1 font-semibold">
          {state === "left" && leg.delayMin > 0
            ? t("Left {delay} late", { delay: duration(leg.delayMin, t) })
            : trainDelay(leg.delayMin, t)}
          {" · "}
          {t("Scheduled {time}", { time: timeIST(Date.parse(leg.dep)) })}
        </p>
      )}
      <FareButton leg={leg} />
    </div>
  );
}

function Options({ routes, query }: { routes: TripPlan["routes"]; query: TripQuery }) {
  const { t } = useT();
  return (
    <section aria-labelledby="options">
      <h2 id="options" className="font-display text-3xl font-bold">
        {t("How you can still get there")}
      </h2>
      <p className="mb-3 text-sm">
        {t(
          query.train
            ? "Other trains with at least {min} minutes to board or change. If the slider makes you too late for one, it moves to the bottom, marked."
            : "Trains with at least {min} minutes to board or change. If the slider makes you too late for one, it moves to the bottom, marked.",
          { min: MIN_RECOMMENDED_BUFFER },
        )}
      </p>
      {routes.length ? (
        <RouteList routes={routes} query={query} />
      ) : (
        <p role="status" className="rounded-xl border-4 border-ink p-4 text-lg font-semibold">
          {t("No train found for today. Check road options.")}
        </p>
      )}
    </section>
  );
}

export function TripLoading() {
  const { t } = useT();
  return (
    <div role="status" className="py-10 text-center">
      <p className="font-display text-3xl font-bold">{t("Checking trains…")}</p>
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
  const { t } = useT();
  return (
    <div role="alert" className="rounded-xl border-4 border-missed p-4">
      <h1 className="font-display text-3xl font-bold">{t(title)}</h1>
      <p className="mt-2 break-words">{t(detail)}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className={`${button} bg-ink text-paper`}>
            {t("Try again")}
          </button>
        )}
        <Link href="/" className={button}>
          {t("Back to search")}
        </Link>
      </div>
    </div>
  );
}
