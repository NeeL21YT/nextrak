/** A calendar file (.ics) with a reminder for each train. Pure. */

export type CalendarEvent = {
  id: string;
  title: string;
  start: number; // epoch ms
  end: number;
  remindMin: number; // minutes before the start
  details: string;
};

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

const escape = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Lines longer than 75 bytes are continued on the next, without cutting a letter. */
function fold(line: string) {
  const bytes = new TextEncoder();
  let out = "";
  let used = 0;
  for (const letter of line) {
    const size = bytes.encode(letter).length;
    if (used + size > 75) {
      out += "\r\n ";
      used = 1;
    }
    out += letter;
    used += size;
  }
  return out;
}

export function calendarFile(events: CalendarEvent[], now = Date.now()) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nextrak//Plan//EN",
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${event.id}@nextrak`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(event.start)}`,
      `DTEND:${stamp(event.end)}`,
      `SUMMARY:${escape(event.title)}`,
      `DESCRIPTION:${escape(event.details)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(event.title)}`,
      `TRIGGER:-PT${event.remindMin}M`,
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
