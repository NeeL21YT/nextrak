import { stationName } from "@/lib/stations";
import { MIN_RECOMMENDED_BUFFER } from "@/lib/search";
import type { Leg, RouteOption, TripQuery, Verdict } from "@/lib/types";
import { TIGHT_MIN, verdictFor } from "@/lib/verdict";
import { useTimes } from "./clock";
import { FareButton } from "./FareButton";
import { duration, expected, otherDay, trainDelay } from "./format";
import { useT } from "./language";
import { rich } from "./Trans";
import { planEvents, planMessage, planTicket } from "./share";
import { ShareButton } from "./ShareButton";
import { VerdictBadge } from "./VerdictBadge";

export function RouteList({ routes, query }: { routes: RouteOption[]; query: TripQuery }) {
  return (
    <ol className="space-y-4">
      {routes.map((route) => (
        <Route
          key={route.legs.map((leg) => `${leg.no}-${leg.dep}`).join("+")}
          route={route}
          query={query}
        />
      ))}
    </ol>
  );
}

const STUB: Record<Verdict, string> = {
  safe: "bg-safe",
  tight: "bg-signboard",
  missed: "bg-missed",
};

/** One option, drawn as a train ticket with a tear-off foot. */
function Route({ route, query }: { route: RouteOption; query: TripQuery }) {
  const { timeIST } = useTimes();
  const { t, locale } = useT();
  const [first, second] = route.legs;
  const last = second ?? first;
  const arrives = expected(last.arr, last.delayMin);
  const spare = route.boardBufferMin;
  const time = duration(spare, t);
  const other = otherDay(arrives, query.date, locale);
  const title =
    route.kind === "split"
      ? t("Change at {station}", { station: stationName(first.to) })
      : t("Direct train");
  const room =
    spare < 0
      ? second
        ? "You get there {time} after the first train leaves."
        : "You get there {time} after the train leaves."
      : spare < TIGHT_MIN
        ? second
          ? "Only {time} before the first train leaves. Not enough to board."
          : "Only {time} before the train leaves. Not enough to board."
        : spare < MIN_RECOMMENDED_BUFFER
          ? "Only {time} to spare, under the {min} min we recommend."
          : second
            ? "{time} to spare before the first train leaves."
            : "{time} to spare before the train leaves.";
  const shared = { query, legs: route.legs, arrivesAt: arrives, time: timeIST, t, locale };

  return (
    <li className="relative rounded-xl border-2 border-ink">
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-2 rounded-l-[10px] ${STUB[route.verdict]}`}
      />
      <div className="pl-2">
        <div className="flex items-start justify-between gap-3 px-3 pt-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-widest">
              {t(second ? "2 trains, 1 change" : "1 train, no change")}
            </p>
            <h3 className="font-display text-2xl font-bold">{title}</h3>
          </div>
          <span className="-rotate-3">
            <VerdictBadge verdict={route.verdict} />
          </span>
        </div>
        <p className={`px-3 text-sm ${spare < MIN_RECOMMENDED_BUFFER ? "font-semibold" : ""}`}>
          {t(room, { time, min: MIN_RECOMMENDED_BUFFER })}
        </p>

        <LegRow leg={first} query={query} />
        {second && (
          <>
            {route.connectBufferMin !== undefined && (
              <Connection station={first.to} bufferMin={route.connectBufferMin} />
            )}
            <LegRow leg={second} query={query} />
          </>
        )}
      </div>

      <Perforation />
      <div className="py-2 pl-5 pr-3">
        <p>
          {rich(
            t(route.verdict === "missed" ? "Would reach {station} at {time}" : "Reaches {station} at {time}"),
            {
              station: <strong>{stationName(last.to)}</strong>,
              time: <strong className="tabular-nums">{timeIST(arrives)}</strong>,
            },
          )}
          {other && ` ${t("on {day}", { day: other })}`}
          {last.to !== query.to &&
            ` ${t("(counts as reaching {station})", { station: stationName(query.to) })}`}
        </p>
        {route.verdict !== "missed" && (
          <ShareButton
            text={planMessage(shared)}
            ticket={planTicket(shared)}
            events={planEvents(shared)}
          />
        )}
      </div>
    </li>
  );
}

/** The dashed tear line, with a half-round notch punched into each edge. */
function Perforation() {
  const notch = "absolute -top-[9px] size-4 rounded-full border-2 border-ink bg-paper";
  return (
    <div aria-hidden="true" className="relative border-t-2 border-dashed border-ink">
      <span className={`${notch} -left-[9px] [clip-path:inset(0_0_0_50%)]`} />
      <span className={`${notch} -right-[9px] [clip-path:inset(0_50%_0_0)]`} />
    </div>
  );
}

export function Connection({ station, bufferMin }: { station: string; bufferMin: number }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-y-2 border-dashed border-ink px-3 py-2">
      <p className="font-semibold">
        {t(bufferMin < 0 ? "You reach {station} {time} too late" : "{time} gap at {station}", {
          station: stationName(station),
          time: duration(bufferMin, t),
        })}
      </p>
      <VerdictBadge verdict={verdictFor(bufferMin)} />
    </div>
  );
}

export function LegRow({ leg, query }: { leg: Leg; query: TripQuery }) {
  const { timeIST } = useTimes();
  const { t } = useT();
  const departs = expected(leg.dep, leg.delayMin);
  const arrives = expected(leg.arr, leg.delayMin);
  const time = "font-display text-3xl font-bold leading-none tabular-nums sm:text-4xl";
  const dot = "size-2.5 shrink-0 rounded-full border-2 border-ink";

  return (
    <div className="px-3 py-3">
      <p className="text-sm font-semibold">
        {leg.no} {leg.name}
      </p>

      {/* Departure, a length of line labelled with the travel time, then arrival. */}
      <div className="mt-2 flex items-center gap-2">
        <p className={time}>
          <span className="sr-only">{t("Departs")} </span>
          {timeIST(departs)}
        </p>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-sm">
            <span className="sr-only">{t("Travel time")} </span>
            {duration((arrives - departs) / 60000, t)}
          </p>
          <div aria-hidden="true" className="flex items-center">
            <span className={dot} />
            <span className="h-0.5 flex-1 bg-ink" />
            <span className={`${dot} bg-ink`} />
          </div>
        </div>
        <p className={time}>
          <span className="sr-only">{t("Arrives")} </span>
          {timeIST(arrives)}
        </p>
      </div>

      <div className="mt-1 grid grid-cols-2 gap-3">
        <Stop code={leg.from} iso={leg.dep} leg={leg} date={query.date} />
        <Stop code={leg.to} iso={leg.arr} leg={leg} date={query.date} end />
      </div>
      {leg.delayMin !== 0 && (
        <p className="mt-2 inline-block rounded bg-signboard px-2 py-0.5 text-sm font-semibold">
          {trainDelay(leg.delayMin, t)}
        </p>
      )}
      {leg.source === "sample" && (
        <p className="mt-1 text-sm">{t("Sample time, made up for this demo.")}</p>
      )}
      <FareButton leg={leg} />
    </div>
  );
}

/** What goes under a time: the station, and anything unusual about the time. */
function Stop({
  code,
  iso,
  leg,
  date,
  end,
}: {
  code: string;
  iso: string;
  leg: Leg;
  date: string;
  end?: boolean;
}) {
  const { timeIST } = useTimes();
  const { t, locale } = useT();
  const other = otherDay(expected(iso, leg.delayMin), date, locale);
  return (
    <p className={`min-w-0 ${end ? "text-end" : ""}`}>
      <span className="block font-display text-xl font-semibold">{stationName(code)}</span>
      {other && <span className="block text-sm">{other}</span>}
      {leg.delayMin !== 0 && (
        <span className="block text-sm">
          {t("Scheduled {time}", { time: timeIST(Date.parse(iso)) })}
        </span>
      )}
    </p>
  );
}
