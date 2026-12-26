import { stationName } from "@/lib/stations";
import type { RoadOption, TripQuery } from "@/lib/types";
import { useTimes } from "./clock";
import { duration, otherDay } from "./format";
import { Connection, LegRow } from "./RouteList";
import { VerdictBadge } from "./VerdictBadge";

export function RoadOptions({
  options,
  query,
  readyAt,
}: {
  options: RoadOption[];
  query: TripQuery;
  readyAt: number;
}) {
  const { timeIST } = useTimes();
  if (!options.length) return null;
  const estimated = options.some((option) => option.road.source === "estimate");

  return (
    <section aria-labelledby="road">
      <h2 id="road" className="font-display text-3xl font-bold">
        Or go by road
      </h2>
      <p className="mb-3 text-sm">
        Leaving {stationName(query.from)} at {timeIST(readyAt)}. Drive time only: no traffic,
        or time to find a ride.
      </p>
      <ol className="space-y-4">
        {options.map((option) => (
          <Road key={option.kind} option={option} query={query} />
        ))}
      </ol>
      <p className="mt-2 text-xs">
        {estimated ? "Saved road estimates" : "Road routes by OSRM"}. Map data ©{" "}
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
    </section>
  );
}

function Road({ option, query }: { option: RoadOption; query: TripQuery }) {
  const { timeIST } = useTimes();
  const { road, arrivesAt } = option;
  const train = option.kind === "road-train" ? option : null;
  const junction = train?.leg.from;
  const end = train ? train.leg.to : query.to;
  const other = otherDay(arrivesAt, query.date);

  return (
    <li className="overflow-hidden rounded-xl border-2 border-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-3 py-2">
        <h3 className="font-display text-2xl font-bold">
          {junction ? `Road to ${stationName(junction)}, then train` : "Road all the way"}
        </h3>
        {train && <VerdictBadge verdict={train.verdict} />}
      </div>
      <p className="px-3 py-2">
        Drive <strong>{Math.round(road.km)} km</strong>, about{" "}
        <strong>{duration(road.minutes)}</strong>
        {train && junction && `, reaching ${stationName(junction)} at ${timeIST(train.junctionAt)}`}
        .
      </p>
      {train && junction && (
        <>
          <Connection station={junction} bufferMin={train.bufferMin} />
          <LegRow leg={train.leg} query={query} />
        </>
      )}
      <p className="border-t-2 border-ink px-3 py-2">
        {train?.verdict === "missed" ? "Would reach" : "Reaches"}{" "}
        <strong>{stationName(end)}</strong> at{" "}
        <strong className="tabular-nums">{timeIST(arrivesAt)}</strong>
        {other && ` on ${other}`}
        {end !== query.to && ` (counts as reaching ${stationName(query.to)})`}
      </p>
    </li>
  );
}
