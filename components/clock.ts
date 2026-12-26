"use client";

/** The 12-hour or 24-hour choice, remembered in this browser. */
import { useSyncExternalStore } from "react";
import { stampIST, timeIST } from "./format";

const KEY = "nextrak:hour12";
const listeners = new Set<() => void>();
let choice: boolean | undefined; // cached, and the fallback if storage is blocked

function read() {
  if (choice === undefined) {
    try {
      choice = localStorage.getItem(KEY) === "1";
    } catch {
      choice = false;
    }
  }
  return choice;
}

export function setHour12(hour12: boolean) {
  choice = hour12;
  try {
    localStorage.setItem(KEY, hour12 ? "1" : "0");
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
  listeners.forEach((tell) => tell());
}

function subscribe(tell: () => void) {
  // Another tab changed it.
  const fromStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    choice = undefined;
    tell();
  };
  listeners.add(tell);
  window.addEventListener("storage", fromStorage);
  return () => {
    listeners.delete(tell);
    window.removeEventListener("storage", fromStorage);
  };
}

export const useHour12 = () => useSyncExternalStore(subscribe, read, () => false);

/** Time formatters that follow the choice. */
export function useTimes() {
  const hour12 = useHour12();
  return {
    timeIST: (ms: number) => timeIST(ms, hour12),
    stampIST: (iso: string, locale?: string) => stampIST(iso, hour12, locale),
  };
}

const everyQuarterMinute = (tick: () => void) => {
  const timer = setInterval(tick, 15_000);
  return () => clearInterval(timer);
};
const thisMinute = () => Math.floor(Date.now() / 60_000) * 60_000;

/** The current time, to the minute. 0 on the server. */
export const useNow = () => useSyncExternalStore(everyQuarterMinute, thisMinute, () => 0);
