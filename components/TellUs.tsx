"use client";

import { useEffect, useRef, useState } from "react";
import type { Station } from "@/lib/station-search";
import { useT } from "./language";

export type Told = {
  heard: string;
  from: Station | null;
  to: Station | null;
  train: string;
  date: string;
  time: string;
};

type State =
  | { step: "idle" | "busy" | "listening" }
  | { step: "error"; message: string }
  | { step: "done"; heard: string };

const UNAVAILABLE = "The assistant is not available. Fill in the form below.";
const LIMIT_SECONDS = 20;

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const button =
  "min-h-11 cursor-pointer rounded-md border-2 border-ink px-4 font-semibold disabled:cursor-wait";

/** Fills the form from the passenger's own words, typed or spoken. Gemini only reads them. */
export function TellUs({ onTold }: { onTold: (told: Told) => void }) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ step: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);

  // Never leave the microphone on behind the page.
  useEffect(
    () => () => {
      const active = recorder.current;
      if (!active) return;
      active.onstop = null;
      active.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function send(words: { text: string } | { audio: string; mime: string }) {
    const fail = (message: string) => setState({ step: "error", message });
    setState({ step: "busy" });
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(words),
      });
      if (res.status === 429) return fail("Too many searches. Please wait a little and try again.");
      if (res.status === 422) {
        return fail("We could not read a trip from that. Say where you are and where you are going.");
      }
      if (!res.ok) return fail(UNAVAILABLE);
      const told = (await res.json()) as Told;
      onTold(told);
      setState({ step: "done", heard: told.heard });
    } catch {
      fail(UNAVAILABLE);
    }
  }

  async function speak() {
    if (state.step === "listening") return recorder.current?.stop();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setState({ step: "error", message: "Allow the microphone to speak your trip." });
    }
    const active = new MediaRecorder(stream);
    const parts: Blob[] = [];
    const timer = setTimeout(() => active.state === "recording" && active.stop(), LIMIT_SECONDS * 1000);
    active.ondataavailable = (event) => parts.push(event.data);
    active.onstop = async () => {
      clearTimeout(timer);
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      const blob = new Blob(parts, { type: active.mimeType });
      // Safari records MP4 and others WebM; Gemini knows the first as M4A.
      const type = active.mimeType.split(";")[0].replace("audio/mp4", "audio/m4a");
      await send({ audio: await base64(blob), mime: type || "audio/webm" });
    };
    recorder.current = active;
    active.start();
    setState({ step: "listening" });
  }

  const busy = state.step === "busy";
  return (
    <section aria-labelledby="tell-us" className="mb-4 rounded-xl border-4 border-ink bg-paper p-4 sm:p-6">
      <h2 id="tell-us" className="font-display text-2xl font-bold">
        {t("Tell us what happened")}
      </h2>
      <p className="text-sm">{t("Type or speak, in your own language.")}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) void send({ text });
        }}
      >
        <textarea
          aria-labelledby="tell-us"
          dir="auto"
          rows={2}
          maxLength={300}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("I missed my train from Udalguri to Guwahati")}
          className="mt-2 block w-full rounded-md border-2 border-ink bg-paper p-3 text-base text-ink"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !text.trim()} className={`${button} bg-ink text-paper disabled:opacity-60`}>
            {t("Fill my trip")}
          </button>
          <button
            type="button"
            onClick={speak}
            disabled={busy}
            aria-pressed={state.step === "listening"}
            className={`${button} flex items-center gap-2 ${state.step === "listening" ? "bg-missed text-white" : "bg-paper"}`}
          >
            {state.step === "listening" ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="9" y="3" width="6" height="12" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            )}
            {state.step === "listening" ? t("Stop") : t("Speak")}
          </button>
        </div>
      </form>
      <div role="status" className="text-sm font-semibold">
        {state.step === "listening" && <p className="mt-2">{t("Listening…")}</p>}
        {state.step === "busy" && <p className="mt-2">{t("Reading your trip…")}</p>}
        {state.step === "error" && <p className="mt-2">{t(state.message)}</p>}
        {state.step === "done" && (
          <>
            {state.heard && (
              <p className="mt-2 font-normal" dir="auto">
                {t("We heard: {text}", { text: state.heard })}
              </p>
            )}
            <p className="mt-2">{t("Check the details, then tap Find my options.")}</p>
          </>
        )}
      </div>
      <p className="mt-2 text-xs">
        {t("Your words are sent to Google Gemini or Groq to read your trip. Nextrak does not save them.")}
      </p>
    </section>
  );
}
