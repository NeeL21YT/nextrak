import { stationName } from "@/lib/stations";
import type { Leg, Verdict } from "@/lib/types";
import { useNow, useTimes } from "./clock";
import { departureState, duration, expected, otherDay } from "./format";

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
  const departs = expected(leg.dep, leg.delayMin);
  const state = departureState(leg.departed, departs, useNow());
  const share = Math.min(1, Math.max(0, bufferMin) / Math.max(scaleMin, 60));
  const headline =
    bufferMin > 0
      ? `${duration(bufferMin)} gap`
      : bufferMin < 0
        ? `${duration(bufferMin)} too late`
        : "No gap left";

  return (
    <figure className="m-0">
      <figcaption
        className={`text-center font-display text-4xl font-bold ${
          verdict === "missed" ? "text-missed" : verdict === "safe" ? "text-safe" : "text-ink"
        }`}
      >
        {headline}
        <span className="sr-only">
          . You reach {stationName(leg.from)} at {timeIST(readyAt)}. Train {leg.no}{" "}
          {{ left: "left", due: "was due to leave", expected: "is expected to leave" }[state]} at{" "}
          {timeIST(departs)}.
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
        <Point title="You arrive" ms={readyAt} date={date} />
        <Point
          title={{ left: "Train left", due: "Train was due", expected: "Train leaves" }[state]}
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
  const other = otherDay(ms, date);
  return (
    <p className={end ? "text-right" : ""}>
      <span className="block text-sm">{title}</span>
      <span className="font-display text-3xl font-bold tabular-nums">{timeIST(ms)}</span>
      {other && <span className="block text-sm">{other}</span>}
    </p>
  );
}
