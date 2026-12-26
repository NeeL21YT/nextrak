"use client";

import { LANGUAGES } from "@/lib/i18n";
import { setLanguage, useT } from "./language";

/** A globe button with a native menu laid over it. */
export function LanguagePicker() {
  const { t, code } = useT();
  return (
    <label className="relative flex size-10 shrink-0 items-center justify-center rounded-md border-2 border-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink sm:size-11">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z" />
      </svg>
      <select
        aria-label={t("Language")}
        title={t("Language")}
        value={code}
        onChange={(event) => void setLanguage(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {LANGUAGES.map((language) => (
          <option key={language.code} value={language.code} className="bg-paper text-ink">
            {language.name}
          </option>
        ))}
      </select>
    </label>
  );
}
