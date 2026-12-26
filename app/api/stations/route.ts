import { limited, LIMITS } from "../../../lib/rate-limit";
import { searchStations } from "../../../lib/station-data";

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (!q || q.length > 50) {
    return Response.json({ error: "q must be 1 to 50 characters" }, { status: 400 });
  }
  const refused = limited(request, LIMITS.stations);
  if (refused) return refused;
  return Response.json(searchStations(q));
}
