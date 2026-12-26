import { limited, LIMITS } from "../../../../lib/rate-limit";
import { nearestStations } from "../../../../lib/station-data";

const within = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Math.abs(value) <= limit;

/** POST, so that a passenger's position never appears in an address or a log of addresses. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { lat?: unknown; lng?: unknown } | null;
  if (!body || !within(body.lat, 90) || !within(body.lng, 180)) {
    return Response.json({ error: "lat and lng are required" }, { status: 400 });
  }
  const refused = limited(request, LIMITS.nearest);
  if (refused) return refused;
  return Response.json({ stations: nearestStations({ lat: body.lat, lng: body.lng }) });
}
