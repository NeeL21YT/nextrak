import type { TripQuery } from "./types";

/** Today's date in India, as YYYY-MM-DD. */
export const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** The time now in India, as HH:MM. */
export const nowIST = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());

/**
 * The time to prefill: `preferred`, unless it is earlier than `earliest`. Then
 * the next 5-minute mark, without rolling past midnight.
 */
export const prefillTime = (preferred: string, earliest?: string) => {
  if (!earliest || preferred >= earliest) return preferred;
  const [h, m] = earliest.split(":").map(Number);
  const next = Math.ceil((h * 60 + m) / 5) * 5;
  if (next >= 24 * 60) return earliest;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(next / 60))}:${two(next % 60)}`;
};

/** The demo story: heading to Guwahati on the 15816 Intercity from Udalguri. */
export const demoQuery = (date: string): TripQuery => ({
  from: "ULG",
  to: "GHY",
  train: "15816",
  date,
  at: "06:00",
});
