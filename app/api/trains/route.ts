import { listTrains } from "../../../lib/railradar";
import { limited, LIMITS } from "../../../lib/rate-limit";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const [from, to, date] = ["from", "to", "date"].map((name) => params.get(name) ?? "");
  const code = /^[A-Z]{1,7}$/;
  if (!code.test(from) || !code.test(to) || from === to || !/^20\d{2}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: "from, to and date are required" }, { status: 400 });
  }
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return Response.json({ error: "date is not a real calendar date" }, { status: 400 });
  }
  const refused = limited(request, LIMITS.trains);
  if (refused) return refused;
  return Response.json(await listTrains(from, to, date, params.get("ends") === "1"));
}
