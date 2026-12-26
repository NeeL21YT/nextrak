import { askGemini, askKey, checked, type Words } from "../../../lib/ask";
import { nowIST, todayIST } from "../../../lib/demo";
import { limited, LIMITS } from "../../../lib/rate-limit";
import { findStation } from "../../../lib/station-data";

const MAX_TEXT = 300;
const MAX_AUDIO = 1_500_000; // base64 characters: well over 20 seconds of speech
const AUDIO = /^audio\/(webm|ogg|m4a|mp3|mpeg|wav|aac)$/;

function wordsFrom(body: Record<string, unknown> | null): Words | null {
  const { text, audio, mime } = body ?? {};
  if (typeof text === "string" && text.trim() && text.length <= MAX_TEXT) return { text: text.trim() };
  if (typeof audio !== "string" || !audio || audio.length > MAX_AUDIO) return null;
  return typeof mime === "string" && AUDIO.test(mime) ? { audio, mime } : null;
}

/** POST, so that what a passenger says never appears in an address or a log of addresses. */
export async function POST(request: Request) {
  const words = wordsFrom((await request.json().catch(() => null)) as Record<string, unknown> | null);
  if (!words) return Response.json({ error: "text or audio is required" }, { status: 400 });
  if (!askKey()) return Response.json({ error: "Not set up" }, { status: 503 });
  const refused = limited(request, LIMITS.ask);
  if (refused) return refused;

  try {
    const today = todayIST();
    const said = await askGemini(words, today, nowIST());
    const from = findStation(said.from, said.fromCode) ?? null;
    let to = findStation(said.to, said.toCode) ?? null;
    if (to && to.code === from?.code) to = null;
    if (!from && !to) return Response.json({ error: "No trip found" }, { status: 422 });
    const original = "text" in words ? words.text : "";
    return Response.json({
      heard: original ? "" : said.heard,
      from,
      to,
      ...checked(said, original, today),
    });
  } catch (error) {
    console.warn(error instanceof Error ? error.message : "Gemini unavailable");
    return Response.json({ error: "Assistant unavailable" }, { status: 502 });
  }
}
