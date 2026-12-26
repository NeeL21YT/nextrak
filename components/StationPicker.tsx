"use client";

import { useEffect, useState } from "react";
import type { Station } from "@/lib/station-search";
import { useT } from "./language";

const text = (s: Station) => `${s.name} (${s.code})`;

/** A search box over all stations. The form receives the station code. */
export function StationPicker({
  name,
  title,
  value,
  onChange,
  invalid,
}: {
  name: string;
  title: string;
  value: Station | null;
  onChange: (value: Station) => void;
  invalid?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null); // null: not searching
  const [found, setFound] = useState<{ q: string; stations: Station[] }>();
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const { t } = useT();
  const q = typed?.trim() ?? "";
  const options = found && found.q === q ? found.stations : [];
  const listId = `${name}-options`;

  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stations?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        setFound({ q, ...(await res.json()) });
        setActive(0);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const pick = (station: Station) => {
    onChange(station);
    setTyped(null);
  };

  return (
    <div className="relative min-w-0">
      <label className="mb-1 block text-sm font-semibold" htmlFor={name}>
        {title}
      </label>
      <input type="hidden" name={name} value={value?.code ?? ""} />
      <input
        id={name}
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "same-station" : undefined}
        autoComplete="off"
        placeholder={t("Station name or code")}
        className="block h-12 w-full min-w-0 rounded-md border-2 border-ink bg-paper px-3 font-display text-2xl font-semibold text-ink"
        // The browser blocks the form until a station has been picked.
        required
        value={typed ?? (value ? text(value) : "")}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={() => {
          // Keep the old station unless an exact code was typed.
          const exact = options.find((s) => s.code === q.toUpperCase());
          if (exact) pick(exact);
          else setTyped(null);
        }}
        onKeyDown={(event) => {
          if (typed === null) return;
          if (event.key === "Escape") setTyped(null);
          if (event.key === "Enter") {
            event.preventDefault();
            if (options[active]) pick(options[active]);
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + options.length) % (options.length || 1));
          }
        }}
      />
      {q && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border-2 border-ink bg-paper text-ink">
          <ul id={listId} role="listbox" aria-label={title}>
            {options.map((station, i) => (
              <li
                key={station.code}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Keep focus in the input so blur does not close the list first.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(station)}
                className={`flex min-h-11 cursor-pointer items-center px-3 py-1 ${i === active ? "bg-signboard" : ""}`}
              >
                <span>
                  {text(station)}
                  {station.state && <span className="block text-sm">{station.state}</span>}
                </span>
              </li>
            ))}
          </ul>
          {!options.length && (
            <p role="status" className="px-3 py-2 text-sm">
              {t(failed ? "Search is unavailable." : found?.q === q ? "No station found." : "Searching…")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
