/** Display helpers. Everything is shown in IST, whatever the browser's time zone. */

const zone = "Asia/Kolkata";

const time24 = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const time12 = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h12",
});
const day = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  weekday: "short",
  month: "short",
  day: "numeric",
});
const shortDay = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  month: "short",
  day: "numeric",
});
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: zone });

export const timeIST = (ms: number, hour12 = false) =>
  (hour12 ? time12 : time24).format(ms);

/** "Dec 26, 14:05 IST" */
export const stampIST = (iso: string, hour12 = false) => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "unknown" : `${shortDay.format(ms)}, ${timeIST(ms, hour12)} IST`;
};

/** "Sat, Dec 26" from YYYY-MM-DD. */
export const dateLabel = (date: string) => {
  const ms = Date.parse(`${date}T12:00:00+05:30`);
  return Number.isNaN(ms) ? date : day.format(ms);
};

/** The calendar day of `ms`, only when it is not the travel date. */
export const otherDay = (ms: number, date: string) =>
  isoDay.format(ms) === date ? null : shortDay.format(ms);

/** A scheduled time plus the train's own delay, as epoch ms. */
export const expected = (iso: string, delayMin: number) =>
  Date.parse(iso) + delayMin * 60_000;

/** 95 -> "1 h 35 min" */
export const duration = (minutes: number) => {
  const total = Math.abs(Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/**
 * "left" only when live data saw it go. A passed time alone means "due", since
 * a train without live data may still be waiting.
 */
export const departureState = (departed: boolean | undefined, departs: number, now: number) =>
  departed ? "left" : departs < now ? "due" : "expected";

export const trainDelay = (delayMin: number) =>
  delayMin > 0
    ? `Train running ${duration(delayMin)} late`
    : `Train running ${duration(delayMin)} early`;
