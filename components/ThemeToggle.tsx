"use client";

import { useSyncExternalStore } from "react";
import { useT } from "./language";
import { THEME_KEY } from "./theme";

const root = () => document.documentElement;
const isDark = () => root().dataset.theme === "dark";

const apply = (dark: boolean) => {
  root().dataset.theme = dark ? "dark" : "light";
};

function stored() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function subscribe(tell: () => void) {
  const observer = new MutationObserver(tell);
  observer.observe(root(), { attributes: true, attributeFilter: ["data-theme"] });
  // With no choice of their own, follow the device as it changes.
  const device = window.matchMedia("(prefers-color-scheme: dark)");
  const follow = () => {
    if (!stored()) apply(device.matches);
  };
  device.addEventListener("change", follow);
  return () => {
    observer.disconnect();
    device.removeEventListener("change", follow);
  };
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  const { t } = useT();

  function toggle() {
    apply(!dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? "light" : "dark");
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t("Dark mode")}
      aria-pressed={dark}
      title={dark ? t("Switch to light mode") : t("Switch to dark mode")}
      className={`flex size-10 sm:size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border-2 border-ink ${dark ? "bg-ink text-paper" : "bg-paper text-ink"}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
        <path d="M20.5 14.6A9 9 0 0 1 9.4 3.5 9 9 0 1 0 20.5 14.6Z" />
      </svg>
    </button>
  );
}
