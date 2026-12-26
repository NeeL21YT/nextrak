"use client";

import { useEffect, useRef, useState } from "react";
import type { TrainChoice } from "@/lib/railradar";
import { matchTrains } from "@/lib/train-search";
import { useTimes } from "./clock";
import { useT } from "./language";

const FULL_NUMBER = /^\d{5}$/;
const PICK_ONE = "Pick a train from the list, or clear this box.";

type List = {
  key: string;
  trains: TrainChoice[];
  sample?: boolean;
  failed?: boolean;
  hasEnds?: boolean;
};

/**
 * Optional train box. Type a name or number. The form receives the number.
 * The list is fetched only when the box is used, to save API requests.
 */
export function TrainPicker({
  value,
  onChange,
  from,
  to,
  date,
}: {
  value: string; // train number, or ""
  onChange: (no: string) => void;
  from?: string;
  to?: string;
  date: string;
}) {
  const { timeIST } = useTimes();
  const { t } = useT();
  const [typed, setTyped] = useState<string | null>(null); // null: showing `value`
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [list, setList] = useState<List>();

  const key =
    from && to && from !== to && date ? new URLSearchParams({ from, to, date }).toString() : "";
  const current = list?.key === key ? list : undefined;
  const trains = current?.trains ?? [];
  const matches = matchTrains(trains, typed ?? "");
  const chosen = trains.find((t) => t.no === value);
  // Text that names no train blocks the form; say so once the list is closed.
  const stray = !value && !!typed?.trim();
  const unmatched = !open && stray;
  // A word that fits no name may be the town the train starts from.
  const needsEnds =
    !!current && !current.failed && !current.sample && !current.hasEnds &&
    trains.length > 0 && !matches.length && /[a-z]/i.test(typed ?? "");
  // With no match, offer the whole route, but pick nothing until asked.
  const noMatch = trains.length > 0 && !matches.length && !needsEnds;
  const shown = noMatch ? trains : matches;
  const offset = noMatch ? 1 : 0; // active 0 then highlights nothing
  const highlighted = active - offset;

  // Derived from what is in the box, so picking a train always clears it.
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.setCustomValidity(stray ? t(PICK_ONE) : "");
  }, [stray, t]);

  useEffect(() => {
    if (!open || !key || current) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/trains?${key}`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        setList({ key, ...(await res.json()) });
      } catch {
        if (!controller.signal.aborted) setList({ key, trains: [], failed: true });
      }
    })();
    return () => controller.abort();
  }, [open, key, current]);

  useEffect(() => {
    if (!open || !needsEnds) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/trains?${key}&ends=1`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        setList({ key, hasEnds: true, ...(await res.json()) });
      } catch {
        if (controller.signal.aborted) return;
        setList((old) => old && { ...old, hasEnds: true });
      }
    })();
    return () => controller.abort();
  }, [open, needsEnds, key]);

  const pick = (train: TrainChoice) => {
    onChange(train.no);
    setTyped(null);
    setOpen(false);
  };

  return (
    <div className="relative min-w-0 sm:col-span-2">
      <label className="mb-1 block text-sm font-semibold" htmlFor="train">
        {t("Train name or number")} <span className="font-normal">{t("(optional)")}</span>
      </label>
      <input type="hidden" name="train" value={value} />
      <input
        id="train"
        ref={input}
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls="train-options"
        aria-autocomplete="list"
        aria-activedescendant={
          open && shown[highlighted] ? `train-${highlighted}` : undefined
        }
        aria-invalid={unmatched || undefined}
        aria-describedby={unmatched ? "train-unmatched" : undefined}
        autoComplete="off"
        placeholder={t("e.g. Intercity, or 5 digits")}
        className="block h-12 w-full min-w-0 rounded-md border-2 border-ink bg-paper px-3 font-display text-2xl font-semibold text-ink"
        value={typed ?? (chosen ? `${chosen.no} ${chosen.name}` : value)}
        onFocus={(event) => {
          setOpen(true);
          setActive(0);
          event.target.select();
        }}
        onChange={(event) => {
          const text = event.target.value;
          setTyped(text);
          setOpen(true);
          setActive(0);
          onChange(FULL_NUMBER.test(text.trim()) ? text.trim() : "");
        }}
        onBlur={() => {
          setOpen(false);
          const text = typed?.trim();
          if (text === undefined) return;
          if (!text) return setTyped(null);
          if (FULL_NUMBER.test(text)) return setTyped(null);
          // Anything else stays in the box, flagged, rather than being dropped.
          if (matches.length === 1) pick(matches[0]);
        }}
        onKeyDown={(event) => {
          if (!open) return;
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" && shown[highlighted]) {
            event.preventDefault();
            pick(shown[highlighted]);
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            const count = shown.length;
            if (!count) return;
            const next =
              highlighted < 0 ? (step > 0 ? 0 : count - 1) : (highlighted + step + count) % count;
            setActive(next + offset);
          }
        }}
      />
      {unmatched && (
        <p id="train-unmatched" role="alert" className="mt-1 text-sm font-semibold">
          {t(PICK_ONE)}
        </p>
      )}
      {open && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border-2 border-ink bg-paper text-ink">
          {(!shown.length || needsEnds || noMatch) && (
            <p role="status" className="px-3 py-2 text-sm">
              {t(!key
                ? "Choose From and To to search by name. A 5-digit number works now."
                : !current
                  ? "Finding trains…"
                  : current.failed
                    ? "The train list is unavailable. Type the number instead."
                    : needsEnds
                      ? "Checking where these trains start…"
                      : noMatch
                        ? "No match. These trains run between your stations on this date:"
                        : "No train runs between these stations on this date.")}
            </p>
          )}
          <ul id="train-options" role="listbox" aria-label={t("Trains")}>
            {shown.map((train, i) => (
              <li
                key={train.no}
                id={`train-${i}`}
                role="option"
                aria-selected={i === highlighted}
                // Keep focus in the input so blur does not close the list first.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(train)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-1 ${i === highlighted ? "bg-signboard" : ""}`}
              >
                <span>
                  {train.name}
                  <span className="block text-sm">
                    {train.no}
                    {train.ends && `, ${train.ends}`}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular-nums">
                  {timeIST(Date.parse(`${date}T${train.dep}:00+05:30`))}
                </span>
              </li>
            ))}
          </ul>
          {current?.sample && shown.length > 0 && (
            <p className="border-t border-ink px-3 py-2 text-sm">{t("Sample trains, made up.")}</p>
          )}
        </div>
      )}
    </div>
  );
}
