import { fareKey, fetchFares } from "../../../lib/fares";
import { limited, LIMITS } from "../../../lib/rate-limit";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const [train, from, to] = ["train", "from", "to"].map((name) => params.get(name) ?? "");
  // Strict patterns: these values end up in the upstream URL.
  const code = /^[A-Z]{1,7}$/;
  if (!/^\d{5}$/.test(train) || !code.test(from) || !code.test(to) || from === to) {
    return Response.json({ error: "train, from and to are required" }, { status: 400 });
  }
  if (!fareKey()) return Response.json({ error: "Prices are not set up" }, { status: 503 });
  const refused = limited(request, LIMITS.fare);
  if (refused) return refused;
  try {
    return Response.json(await fetchFares(train, from, to));
  } catch (error) {
    console.warn(error instanceof Error ? error.message : "Fare unavailable");
    return Response.json({ error: "Price unavailable" }, { status: 502 });
  }
}
