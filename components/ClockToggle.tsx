"use client";

import { setHour12, useHour12 } from "./clock";
import { useT } from "./language";

export function ClockToggle() {
  const hour12 = useHour12();
  const { t } = useT();
  return (
    <div role="group" aria-label={t("Time format")} className="flex shrink-0 rounded-md border-2 border-ink">
      {[true, false].map((value) => (
        <button
          key={String(value)}
          type="button"
          aria-pressed={hour12 === value}
          onClick={() => setHour12(value)}
          className={`min-h-10 min-w-10 sm:min-w-11 cursor-pointer px-2 text-sm font-bold ${
            hour12 === value ? "bg-ink text-paper" : "bg-paper text-ink"
          }`}
        >
          {value ? "12h" : "24h"}
        </button>
      ))}
    </div>
  );
}
