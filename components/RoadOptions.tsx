import { stationName } from "@/lib/stations";
import type { RoadOption, TripQuery } from "@/lib/types";
import { useTimes } from "./clock";
import { duration, otherDay } from "./format";
import { useT } from "./language";
import { rich } from "./Trans";
import { Connection, LegRow } from "./RouteList";
import { planEvents, planMessage, planTicket } from "./share";
import { ShareButton } from "./ShareButton";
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
  const { t } = useT();
  if (!options.length) return null;
  const estimated = options.some((option) => option.road.source === "estimate");

  return (
    <section aria-labelledby="road">
      <h2 id="road" className="font-display text-3xl font-bold">
        {t("Or go by road")}
      </h2>
      <p className="mb-3 text-sm">
        {t("Leaving {station} at {time}. Drive time only: no traffic, or time to find a ride.", {
          station: stationName(query.from),
          time: timeIST(readyAt),
        })}
      </p>
      <ol className="space-y-4">
        {options.map((option) => (
          <Road key={option.kind} option={option} query={query} readyAt={readyAt} />
        ))}
      </ol>
      <p className="mt-2 text-xs">
        {t(estimated ? "Saved road estimates" : "Road routes by OSRM")}.{" "}
        {rich(t("Map data © {link}."), {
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
    </section>
  );
}

function Road({
  option,
  query,
  readyAt,
}: {
  option: RoadOption;
  query: TripQuery;
  readyAt: number;
}) {
  const { timeIST } = useTimes();
  const { t, locale } = useT();
  const { road, arrivesAt } = option;
  const train = option.kind === "road-train" ? option : null;
  const junction = train?.leg.from;
  const end = train ? train.leg.to : query.to;
  const other = otherDay(arrivesAt, query.date, locale);
  const plan = {
    query,
    legs: train ? [train.leg] : [],
    road: { leg: road, leavesAt: readyAt, to: junction ?? query.to },
    arrivesAt,
    time: timeIST,
    t,
    locale,
  };

  return (
    <li className="overflow-hidden rounded-xl border-2 border-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-3 py-2">
        <h3 className="font-display text-2xl font-bold">
          {junction
            ? t("Road to {station}, then train", { station: stationName(junction) })
            : t("Road all the way")}
        </h3>
        {train && <VerdictBadge verdict={train.verdict} />}
      </div>
      <p className="px-3 py-2">
        {rich(t("Drive {distance}, about {time}."), {
          distance: <strong>{Math.round(road.km)} km</strong>,
          time: <strong>{duration(road.minutes, t)}</strong>,
        })}
        {train &&
          junction &&
          ` ${t("You reach {station} at {time}.", {
            station: stationName(junction),
            time: timeIST(train.junctionAt),
          })}`}
      </p>
      {train && junction && (
        <>
          <Connection station={junction} bufferMin={train.bufferMin} />
          <LegRow leg={train.leg} query={query} />
        </>
      )}
      <div className="border-t-2 border-ink px-3 py-2">
        <p>
          {rich(
            t(train?.verdict === "missed" ? "Would reach {station} at {time}" : "Reaches {station} at {time}"),
            {
              station: <strong>{stationName(end)}</strong>,
              time: <strong className="tabular-nums">{timeIST(arrivesAt)}</strong>,
            },
          )}
          {other && ` ${t("on {day}", { day: other })}`}
          {end !== query.to &&
            ` ${t("(counts as reaching {station})", { station: stationName(query.to) })}`}
        </p>
        {train?.verdict !== "missed" && (
          <ShareButton text={planMessage(plan)} ticket={planTicket(plan)} events={planEvents(plan)} />
        )}
      </div>
    </li>
  );
}
