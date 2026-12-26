"use client";

import Link from "next/link";
import { useT } from "./language";
import { forgetTrips, useRecentTrips } from "./recent";

/** One tap repeats a search, for today and from now. */
export function RecentTrips({ date, at }: { date: string; at: string }) {
  const trips = useRecentTrips();
  const { t } = useT();
  if (!trips.length || !date || !at) return null;

  return (
    <section aria-labelledby="recent" className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent" className="font-display text-2xl font-bold">
          {t("Recent trips")}
        </h2>
        <button type="button" onClick={forgetTrips} className="min-h-11 cursor-pointer font-semibold underline">
          {t("Clear")}
        </button>
      </div>
      <p className="mb-2 text-sm">{t("Tap to search again for today, from now.")}</p>
      <ul className="space-y-2">
        {trips.map((trip) => (
          <li key={`${trip.from}-${trip.to}-${trip.train}`}>
            <Link
              href={{ pathname: "/trip", query: { from: trip.from, to: trip.to, train: trip.train, date, at } }}
              prefetch={false}
              className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 rounded-md border-2 border-ink px-3 py-2"
            >
              <span className="font-display text-xl font-semibold">
                {t("{from} to {to}", { from: trip.fromName, to: trip.toName })}
              </span>
              {trip.train && <span className="tabular-nums">{trip.train}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
