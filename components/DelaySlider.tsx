import { useTimes } from "./clock";
import { duration } from "./format";

export function DelaySlider({
  value,
  onChange,
  readyAt,
}: {
  value: number;
  onChange: (minutes: number) => void;
  readyAt: number;
}) {
  const { timeIST } = useTimes();
  const late = value === 0 ? "On time" : `${duration(value)} late`;
  return (
    <div className="rounded-xl border-2 border-ink p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="delay" className="font-display text-2xl font-bold">
          How late are you running?
        </label>
        <span className="rounded bg-ink px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-white">
          Simulated
        </span>
      </div>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">
        {late}
        <span className="ml-2 font-sans text-base font-normal">
          at the station {timeIST(readyAt)}
        </span>
      </p>
      <input
        id="delay"
        type="range"
        min={0}
        max={180}
        step={5}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={`${late}, at the station ${timeIST(readyAt)}`}
        aria-describedby="delay-help"
        className="h-12 w-full cursor-pointer accent-ink"
      />
      <div aria-hidden="true" className="flex justify-between text-sm">
        <span>0 min</span>
        <span>3 h</span>
      </div>
      <p id="delay-help" className="mt-2 text-sm">
        This delays you, not the train.
      </p>
    </div>
  );
}
