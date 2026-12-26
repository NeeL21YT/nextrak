import { useTimes } from "./clock";
import { duration } from "./format";
import { useT } from "./language";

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
  const { t } = useT();
  const late = value === 0 ? t("On time") : t("{time} late", { time: duration(value, t) });
  const at = t("at the station {time}", { time: timeIST(readyAt) });
  return (
    <div className="rounded-xl border-2 border-ink p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="delay" className="font-display text-2xl font-bold">
          {t("How late are you running?")}
        </label>
        <span className="rounded bg-ink px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-paper">
          {t("Simulated")}
        </span>
      </div>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">
        {late}
        <span className="ms-2 font-sans text-base font-normal">{at}</span>
      </p>
      <input
        id="delay"
        type="range"
        min={0}
        max={180}
        step={5}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={`${late}, ${at}`}
        aria-describedby="delay-help"
        className="h-12 w-full cursor-pointer accent-ink"
      />
      <div aria-hidden="true" className="flex justify-between text-sm">
        <span>{duration(0, t)}</span>
        <span>{duration(180, t)}</span>
      </div>
      <p id="delay-help" className="mt-2 text-sm">
        {t("This delays you, not the train.")}
      </p>
    </div>
  );
}
