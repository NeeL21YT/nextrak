/** What a passenger sends to whoever is waiting. Pure data and text, no I/O. */
import { english, type T } from "../lib/i18n";
import { stationName } from "../lib/stations";
import type { Leg, RoadLeg, TripQuery } from "../lib/types";
import type { CalendarEvent } from "./calendar";
import { dateLabel, duration, expected, otherDay, trainDelay } from "./format";

export type Moment = { time: string; day: string | null }; // day: only if not the travel date
export type Ticket = {
  route: string;
  date: string;
  reach: Moment & { station: string };
  segments: {
    before?: string; // the change or wait that comes first
    title: string;
    note?: string;
    from: string;
    to: string;
    dep: Moment;
    arr: Moment;
  }[];
  sample: boolean;
  /** The words printed on the picture. */
  labels: { heading: string; reaching: string; when: string; sample: string; notTicket: string };
};

type Plan = {
  query: TripQuery;
  legs: Leg[];
  road?: { leg: RoadLeg; leavesAt: number; to: string };
  arrivesAt: number;
  time: (ms: number) => string; // follows the 12h or 24h setting
  t?: T;
  locale?: string;
};

/** The plan as a message: arrival first, then one short block for each part. */
export function planMessage(plan: Plan) {
  const ticket = planTicket(plan);
  const t = plan.t ?? english;
  // Say the day too when a time falls after the travel date.
  const at = (m: Moment) => (m.day ? `${m.time} ${t("on {day}", { day: m.day })}` : m.time);

  const parts = ticket.segments.flatMap((part, i) => [
    ...(part.before ? ["", part.before] : []),
    "",
    ticket.segments.length > 1 ? `${i + 1}. ${part.title}` : part.title,
    `${part.from} ${at(part.dep)} → ${part.to} ${at(part.arr)}`,
    ...(part.note ? [part.note] : []),
  ]);

  return [
    t("My new plan (Nextrak)"),
    `${ticket.route}, ${ticket.date}`,
    "",
    t("Reaching {station} around {time}", { station: ticket.reach.station, time: at(ticket.reach) }),
    ...parts,
    "",
    t("Times in IST."),
    // Never let made-up times be taken for real ones by the person reading.
    ...(ticket.sample ? [t("Sample train times, not real ones.")] : []),
  ].join("\n");
}

/** One calendar reminder for each train in the plan. */
export function planEvents(plan: Plan): CalendarEvent[] {
  const details = planMessage(plan);
  return plan.legs.map((leg, i) => ({
    id: `${leg.no}-${leg.dep}`,
    title: `${leg.no} ${leg.name}: ${stationName(leg.from)} → ${stationName(leg.to)}`,
    start: expected(leg.dep, leg.delayMin),
    end: expected(leg.arr, leg.delayMin),
    // Longer for the first, which may still need getting to.
    remindMin: i ? 15 : 60,
    details,
  }));
}

/** The plan in pieces, for the ticket picture and the message. */
export function planTicket({
  query,
  legs,
  road,
  arrivesAt,
  time,
  t = english,
  locale,
}: Plan): Ticket {
  const moment = (ms: number): Moment => ({ time: time(ms), day: otherDay(ms, query.date, locale) });
  const drive = road && {
    from: query.from,
    to: road.to,
    title: t("By road, about {km} km", { km: Math.round(road.leg.km) }),
    dep: road.leavesAt,
    arr: road.leavesAt + road.leg.minutes * 60_000,
    note: undefined as string | undefined,
  };
  const trains = legs.map((leg) => ({
    from: leg.from,
    to: leg.to,
    title: `${leg.no} ${leg.name}`,
    dep: expected(leg.dep, leg.delayMin),
    arr: expected(leg.arr, leg.delayMin),
    note: leg.delayMin ? trainDelay(leg.delayMin, t) : undefined,
  }));
  const parts = [...(drive ? [drive] : []), ...trains];

  const reach = { station: stationName(parts.at(-1)?.to ?? query.to), ...moment(arrivesAt) };

  return {
    route: t("{from} to {to}", { from: stationName(query.from), to: stationName(query.to) }),
    date: dateLabel(query.date, locale),
    reach,
    segments: parts.map((part, i) => ({
      before: i
        ? t("Change at {station}, {time} wait", {
            station: stationName(part.from),
            time: duration((part.dep - parts[i - 1].arr) / 60_000, t),
          })
        : undefined,
      title: part.title,
      note: part.note,
      from: stationName(part.from),
      to: stationName(part.to),
      dep: moment(part.dep),
      arr: moment(part.arr),
    })),
    sample: legs.some((leg) => leg.source === "sample"),
    labels: {
      heading: t("NEXTRAK · MY NEW PLAN"),
      reaching: t("Reaching {station} around", { station: reach.station }),
      when: reach.day ? `${reach.time} ${t("on {day}", { day: reach.day })}` : reach.time,
      sample: t("Sample train times, not real ones."),
      notTicket: t("A travel plan, not a ticket. Times in IST."),
    },
  };
}
