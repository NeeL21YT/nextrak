"use client";

/** The chosen language, remembered in this browser. Its file loads on demand. */
import { useMemo, useSyncExternalStore } from "react";
import { LANGUAGES, translate, type Dict, type T } from "@/lib/i18n";

const KEY = "nextrak:lang";
const ENGLISH: { code: string; dict?: Dict } = { code: "en" };
const listeners = new Set<() => void>();
let snapshot = ENGLISH;
let started = false;
let wanted = 0; // only the latest choice wins, however the files arrive

export async function setLanguage(code: string, remember = true) {
  const language = LANGUAGES.find((l) => l.code === code);
  if (!language) return;
  const turn = ++wanted;
  let dict: Dict | undefined;
  try {
    if (code !== "en") dict = (await import(`../lib/i18n/${code}.json`)).default;
  } catch {
    return; // the file did not load: stay as we are
  }
  if (turn !== wanted) return;

  snapshot = { code, dict };
  document.documentElement.lang = code === "en" ? "en-US" : code;
  document.documentElement.dir = language.rtl ? "rtl" : "ltr";
  if (remember) {
    try {
      localStorage.setItem(KEY, code);
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }
  listeners.forEach((tell) => tell());
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  if (!started) {
    started = true;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved && saved !== "en") void setLanguage(saved, false);
    } catch {
      // Storage is blocked: English.
    }
  }
  return () => {
    listeners.delete(tell);
  };
}

/** Dates in the chosen language, with everyday digits. English if unsupported. */
function dateLocale(code: string) {
  if (code === "en") return "en-US";
  const locale = `${code}-IN-u-nu-latn`;
  return Intl.DateTimeFormat.supportedLocalesOf(locale).length ? locale : "en-US";
}

export function useT() {
  const { code, dict } = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => ENGLISH,
  );
  return useMemo(() => {
    const t: T = (text, vars) => translate(dict, text, vars);
    return { t, code, locale: dateLocale(code) };
  }, [code, dict]);
}
