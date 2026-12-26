"use client";

import { Fragment, type ReactNode } from "react";
import { useT } from "./language";

/** Puts elements where a sentence has `{name}` markers. */
export const rich = (sentence: string, parts: Record<string, ReactNode>) =>
  sentence
    .split(/\{(\w+)\}/)
    .map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>);

/** A translated sentence, for use inside server components. */
export function Trans({ text, parts }: { text: string; parts?: Record<string, ReactNode> }) {
  const { t } = useT();
  return parts ? rich(t(text), parts) : t(text);
}
