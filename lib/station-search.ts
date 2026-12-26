/** Pure helpers for searching the station list. */

export type Station = { code: string; name: string; state?: string };

/** Exact code first, then names and codes that start with the query, then the rest. */
export function searchStationList(list: Station[], query: string, limit = 10): Station[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = ({ code, name }: Station) => {
    const c = code.toLowerCase();
    const n = name.toLowerCase();
    if (c === q) return 0;
    if (n.startsWith(q)) return 1;
    if (c.startsWith(q)) return 2;
    return n.includes(q) ? 3 : -1;
  };
  return list
    .map((station) => ({ station, score: rank(station) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score) // stable: keeps the list's own order
    .slice(0, limit)
    .map((entry) => entry.station);
}
