"use client";

import type { Verdict } from "@/lib/types";
import { useT } from "./language";

export const VERDICT_WORD: Record<Verdict, string> = {
  safe: "Safe",
  tight: "Tight",
  missed: "Missed",
};

export const VERDICT_STYLE: Record<Verdict, string> = {
  safe: "border-safe bg-safe text-white",
  tight: "border-ink bg-signboard text-ink",
  missed: "border-missed bg-missed text-white",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const { t } = useT();
  return (
    <span
      className={`inline-block rounded border-2 px-2 font-display text-lg font-bold uppercase tracking-wide ${VERDICT_STYLE[verdict]}`}
    >
      {t(VERDICT_WORD[verdict])}
    </span>
  );
}
