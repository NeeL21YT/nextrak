/**
 * Request limits, to protect the upstream quotas. Counts are kept in memory, so
 * each server instance counts its own and a restart clears them.
 */
type Window = { limit: number; seconds: number };
export type Rule = { name: string; client: Window[]; everyone?: Window };

const minute = (limit: number): Window => ({ limit, seconds: 60 });
const hour = (limit: number): Window => ({ limit, seconds: 3600 });

/** Tighter where one request can cost several upstream ones. */
export const LIMITS = {
  routes: { name: "routes", client: [minute(15), hour(120)], everyone: minute(60) },
  trains: { name: "trains", client: [minute(20), hour(150)], everyone: minute(60) },
  fare: { name: "fare", client: [minute(20), hour(150)], everyone: minute(60) },
  ask: { name: "ask", client: [minute(6), hour(40)], everyone: minute(12) }, // a free AI quota
  location: { name: "location", client: [minute(30)] },
  nearest: { name: "nearest", client: [minute(20)] },
  stations: { name: "stations", client: [minute(120)] }, // one per pause in typing
} satisfies Record<string, Rule>;

const counts = new Map<string, { used: number; until: number }>();
/** Past this many entries, finished windows are thrown out. */
const MAX_ENTRIES = 5000;

/** The visitor's address, as the hosting platform reports it. */
const clientOf = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
  request.headers.get("x-real-ip") ||
  "unknown";

/** A 429 reply if this request is over a limit; otherwise counts it and returns null. */
export function limited(request: Request, rule: Rule, now = Date.now()) {
  const who = clientOf(request);
  const windows = [
    ...rule.client.map((w) => ({ ...w, key: `${rule.name}|${w.seconds}|${who}` })),
    ...(rule.everyone ? [{ ...rule.everyone, key: `${rule.name}|everyone` }] : []),
  ];
  const current = (key: string) => {
    const entry = counts.get(key);
    return entry && entry.until > now ? entry : undefined;
  };

  // Checked before counting, so a refused request uses up nobody's allowance.
  const wait = Math.max(
    0,
    ...windows.map(({ key, limit }) => {
      const entry = current(key);
      return entry && entry.used >= limit ? entry.until - now : 0;
    }),
  );
  if (wait) {
    return Response.json(
      { error: "Too many requests. Please wait a little and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil(wait / 1000)), "Cache-Control": "no-store" },
      },
    );
  }

  for (const { key, seconds } of windows) {
    const entry = current(key);
    if (entry) entry.used += 1;
    else counts.set(key, { used: 1, until: now + seconds * 1000 });
  }
  if (counts.size > MAX_ENTRIES) {
    for (const [key, entry] of counts) if (entry.until <= now) counts.delete(key);
  }
  return null;
}
