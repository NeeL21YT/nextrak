import { limited, LIMITS } from "../../../../lib/rate-limit";
import { stationPoint } from "../../../../lib/station-data";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code") ?? "";
  if (!/^[A-Z]{1,7}$/.test(code)) {
    return Response.json({ error: "code must be a station code" }, { status: 400 });
  }
  const refused = limited(request, LIMITS.location);
  if (refused) return refused;
  const point = await stationPoint(code);
  if (!point) {
    return Response.json({ error: "Location not available for this station" }, { status: 404 });
  }
  return Response.json(point);
}
