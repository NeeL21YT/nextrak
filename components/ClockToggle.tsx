"use client";

import { setHour12, useHour12 } from "./clock";

export function ClockToggle() {
  const hour12 = useHour12();
  return (
    <div role="group" aria-label="Time format" className="flex shrink-0 rounded-md border-2 border-ink">
      {[true, false].map((value) => (
        <button
          key={String(value)}
          type="button"
          aria-pressed={hour12 === value}
          onClick={() => setHour12(value)}
          className={`min-h-10 min-w-11 cursor-pointer px-2 text-sm font-bold ${
            hour12 === value ? "bg-ink text-white" : "bg-white text-ink"
          }`}
        >
          {value ? "12h" : "24h"}
        </button>
      ))}
    </div>
  );
}
