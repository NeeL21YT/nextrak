import { stationName } from "@/lib/stations";
import type { Leg, Verdict } from "@/lib/types";
import { useNow, useTimes } from "./clock";
import { departureState, duration, expected, otherDay } from "./format";
import { useT } from "./language";

const GAP_STYLE: Record<Verdict, string> = {
  safe: "border-2 border-dashed border-safe bg-safe/10",
  tight: "border-2 border-ink bg-signboard",
  missed: "bg-missed",
};

/** Widest the gap is drawn, as a share of the line. */
const MAX_GAP_PERCENT = 60;

type Props = {
  leg: Leg;
  readyAt: number;
  bufferMin: number;
  verdict: Verdict;
  /** Buffer that fills the widest gap. Keep it fixed while the slider moves. */
  scaleMin: number;
  date: string;
};

export function GapLine({ leg, readyAt, bufferMin, verdict, scaleMin, date }: Props) {
  const { timeIST } = useTimes();
  const { t } = useT();
  const departs = expected(leg.dep, leg.delayMin);
  const state = departureState(leg.departed, departs, useNow());
  const share = Math.min(1, Math.max(0, bufferMin) / Math.max(scaleMin, 60));
  const headline =
    bufferMin > 0
      ? t("{time} gap", { time: duration(bufferMin, t) })
      : bufferMin < 0
        ? t("{time} too late", { time: duration(bufferMin, t) })
        : t("No gap left");

  return (
    <figure className="m-0">
      <figcaption
        className={`text-center font-display text-4xl font-bold ${
          verdict === "missed" ? "text-missed" : verdict === "safe" ? "text-safe" : "text-ink"
        }`}
      >
        {headline}
        <span className="sr-only">
          .{" "}
          {t("You reach {station} at {time}.", {
            station: stationName(leg.from),
            time: timeIST(readyAt),
          })}{" "}
          {t(
            {
              left: "Train {train} left at {time}.",
              due: "Train {train} was due to leave at {time}.",
              expected: "Train {train} is expected to leave at {time}.",
            }[state],
            { train: leg.no, time: timeIST(departs) },
          )}
        </span>
      </figcaption>

      <div aria-hidden="true" className="mt-2 flex h-12 items-center">
        <div className="track h-8 min-w-0 flex-1" />
        <div
          className={`h-12 min-w-2 shrink-0 transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none ${GAP_STYLE[verdict]}`}
          style={{ width: `${share * MAX_GAP_PERCENT}%` }}
        />
        <div className="track h-8 w-1/4 shrink-0" />
      </div>

      <div aria-hidden="true" className="mt-2 flex items-start justify-between gap-4">
        <Point title={t("You arrive")} ms={readyAt} date={date} />
        <Point
          title={t({ left: "Train left", due: "Train was due", expected: "Train leaves" }[state])}
          ms={departs} date={date} end />
      </div>
    </figure>
  );
}

function Point({
  title,
  ms,
  date,
  end,
}: {
  title: string;
  ms: number;
  date: string;
  end?: boolean;
}) {
  const { timeIST } = useTimes();
  const { locale } = useT();
  const other = otherDay(ms, date, locale);
  return (
    <p className={end ? "text-end" : ""}>
      <span className="block text-sm">{title}</span>
      <span className="font-display text-3xl font-bold tabular-nums">{timeIST(ms)}</span>
      {other && <span className="block text-sm">{other}</span>}
    </p>
  );
}
