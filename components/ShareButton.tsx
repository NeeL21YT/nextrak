"use client";

import { useEffect, useState } from "react";
import { calendarFile, type CalendarEvent } from "./calendar";
import { useT } from "./language";
import type { Ticket } from "./share";
import { ticketImage } from "./ticket-image";

const FILE = "nextrak-plan.png";
const box = "inline-flex min-h-11 cursor-pointer items-center rounded-md border-2 border-ink bg-paper px-3 font-semibold";

/** Phones have a share sheet worth opening. Some desktop browsers show nothing. */
const hasShareSheet = () => !!navigator.share && window.matchMedia("(pointer: coarse)").matches;
/** Closing the share sheet is a choice, not a failure. */
const closed = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

type Made = {
  text: string; // the plan it was made from, so a changed plan drops it
  url?: string; // the picture
  note: string;
  manual?: boolean; // copying is blocked: show the words
};

/**
 * Shares the plan as a ticket picture or as text. On a phone, through the share
 * sheet. On a computer, by copying. Nextrak itself sends nothing.
 */
export function ShareButton({
  text,
  ticket,
  events = [],
}: {
  text: string;
  ticket: Ticket;
  events?: CalendarEvent[]; // the trains to be reminded of
}) {
  const [made, setMade] = useState<Made>();
  const { t } = useT();
  const shown = made?.text === text ? made : undefined;

  useEffect(() => {
    const url = made?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [made]);

  function addToCalendar() {
    const file = new Blob([calendarFile(events)], { type: "text/calendar;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "nextrak-plan.ics";
    link.click();
    // Freed later: some browsers read the file after the click returns.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    setMade({ text, note: "Calendar file saved. Open it to add the reminder." });
  }

  async function shareText() {
    if (hasShareSheet()) {
      try {
        return await navigator.share({ text });
      } catch (error) {
        if (closed(error)) return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setMade({ text, note: "Text copied. Paste it into a message." });
    } catch {
      setMade({ text, note: "Copy the text below.", manual: true });
    }
  }

  async function sharePicture() {
    const image = ticketImage(ticket);
    image.catch(() => {}); // handled where it is awaited
    if (hasShareSheet()) {
      try {
        const files = [new File([await image], FILE, { type: "image/png" })];
        if (navigator.canShare?.({ files })) return await navigator.share({ files });
      } catch (error) {
        if (closed(error)) return;
      }
    }

    let copied = false;
    try {
      // The promise goes in unawaited, or Safari no longer counts this as a click.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
      copied = true;
    } catch {
      // Copying is blocked or unsupported: the picture below can still be saved.
    }
    try {
      const url = URL.createObjectURL(await image);
      const note = copied
        ? "Picture copied. Paste it into a message."
        : "Save the picture, or right-click it to copy.";
      setMade({ text, url, note });
    } catch {
      setMade({ text, note: "No picture here. Copy the text below.", manual: true });
    }
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={sharePicture} className={box}>
          {t("Share picture")}
        </button>
        <button type="button" onClick={shareText} className={box}>
          {t("Share text")}
        </button>
        {events.length > 0 && (
          <button type="button" onClick={addToCalendar} className={box}>
            {t("Add to calendar")}
          </button>
        )}
      </div>
      <p role="status" className={shown ? "mt-1 text-sm font-semibold" : "sr-only"}>
        {shown && t(shown.note)}
      </p>
      {shown?.url && (
        <div className="mt-2">
          {/* A picture made in this browser: there is nothing for next/image to optimize. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown.url} alt={text} className="block w-full max-w-sm" />
          <a href={shown.url} download={FILE} className={`${box} mt-2`}>
            {t("Save picture")}
          </a>
        </div>
      )}
      {shown?.manual && (
        <textarea
          readOnly
          rows={12}
          value={text}
          aria-label={t("Your plan, to copy")}
          onFocus={(event) => event.target.select()}
          className="mt-1 block w-full rounded-md border-2 border-ink p-2 text-sm"
        />
      )}
    </div>
  );
}
