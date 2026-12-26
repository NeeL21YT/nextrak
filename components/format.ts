/** Display helpers. Everything is shown in IST, whatever the browser's time zone. */
import { english, type T } from "../lib/i18n";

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
/** Date formatters, one per language. */
const made = new Map<string, Intl.DateTimeFormat>();
function dates(locale: string, long = false) {
  const key = `${locale} ${long}`;
  let format = made.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      timeZone: zone,
      weekday: long ? "short" : undefined,
      month: "short",
      day: "numeric",
    });
    made.set(key, format);
  }
  return format;
}
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: zone });

export const timeIST = (ms: number, hour12 = false) =>
  (hour12 ? time12 : time24).format(ms);

/** "Dec 26, 14:05 IST" */
export const stampIST = (iso: string, hour12 = false, locale = "en-US") => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "unknown" : `${dates(locale).format(ms)}, ${timeIST(ms, hour12)} IST`;
};

/** "Sat, Dec 26" from YYYY-MM-DD. */
export const dateLabel = (date: string, locale = "en-US") => {
  const ms = Date.parse(`${date}T12:00:00+05:30`);
  return Number.isNaN(ms) ? date : dates(locale, true).format(ms);
};

/** The calendar day of `ms`, only when it is not the travel date. */
export const otherDay = (ms: number, date: string, locale = "en-US") =>
  isoDay.format(ms) === date ? null : dates(locale).format(ms);

/** A scheduled time plus the train's own delay, as epoch ms. */
export const expected = (iso: string, delayMin: number) =>
  Date.parse(iso) + delayMin * 60_000;

/** 95 -> "1 h 35 min" */
export const duration = (minutes: number, t: T = english) => {
  const total = Math.abs(Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return t("{m} min", { m });
  return m ? t("{h} h {m} min", { h, m }) : t("{h} h", { h });
};

/**
 * "left" only when live data saw it go. A passed time alone means "due", since
 * a train without live data may still be waiting.
 */
export const departureState = (departed: boolean | undefined, departs: number, now: number) =>
  departed ? "left" : departs < now ? "due" : "expected";

export const trainDelay = (delayMin: number, t: T = english) =>
  delayMin > 0
    ? t("Train running {delay} late", { delay: duration(delayMin, t) })
    : t("Train running {delay} early", { delay: duration(delayMin, t) });
