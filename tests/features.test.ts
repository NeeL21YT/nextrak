import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as fare } from "../app/api/fare/route";
import { POST } from "../app/api/stations/nearest/route";
import { calendarFile } from "../components/calendar";
import { parseTrips, withTrip } from "../components/recent";
import { planEvents } from "../components/share";
import coords from "../lib/station-coords.json";
import { leaveBy } from "../lib/leave";
import { LIMITS, limited } from "../lib/rate-limit";
import { JUNCTIONS, pickJunctions } from "../lib/junctions";
import { getTripData } from "../lib/railradar";
import { planTrip } from "../lib/search";
import type { Leg, TripData } from "../lib/types";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const DATE = "2027-03-06"; // a Saturday, later than any test run

const at = (code: string) => {
  const [lat, lng] = (coords as unknown as Record<string, [number, number]>)[code];
  return { lat, lng };
};
const all = Object.keys(JUNCTIONS).map((code) => [code, at(code)] as [string, { lat: number; lng: number }]);

const leg = (no: string, from: string, to: string, dep: string, arr: string): Leg => ({
  no,
  name: `Train ${no}`,
  from,
  to,
  dep: `${DATE}T${dep}:00+05:30`,
  arr: `${DATE}T${arr}:00+05:30`,
  delayMin: 0,
  source: "live",
});

describe("junctions", () => {
  it("picks ones on the way, and never an end", () => {
    expect(pickJunctions(at("NDLS"), at("AII"), all)).toContain("JP");
    expect(pickJunctions(at("ULG"), at("GHY"), all)).toContain("RNY");
    expect(pickJunctions(at("NDLS"), at("MAS"), all)).toHaveLength(3);
    expect(pickJunctions(at("NDLS"), at("AII"), all)).not.toContain("NDLS");
    expect(pickJunctions(at("NDLS"), at("AII"), all)).not.toContain("HWH");
  });

  it("starts with the junction nearest the start, never one behind it", () => {
    const codes = pickJunctions(at("ULG"), at("PNBE"), all);
    expect(codes[0]).toBe("RNY");
    expect(codes).not.toContain("RPAN");
  });

  it("offers each first train once, at its quickest junction", () => {
    const data: TripData = {
      query: { from: "AAA", to: "BBB", train: "", date: DATE, at: "06:00" },
      original: null,
      direct: [],
      toJunction: [leg("1", "AAA", "J1", "07:00", "08:00"), leg("1", "AAA", "J2", "07:00", "08:30")],
      fromJunction: [leg("2", "J1", "BBB", "09:00", "12:00"), leg("3", "J2", "BBB", "09:30", "11:00")],
      source: "live",
      updatedAt: `${DATE}T06:00:00+05:30`,
    };
    const { routes } = planTrip(data, 0);
    expect(routes.map((r) => r.legs.map((l) => l.no))).toEqual([["1", "3"]]);
  });
});

describe("live search through a junction", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const item = (number: string, departure: string, arrival: string) => ({
    train: { number, name: `Train ${number}` },
    from: { departure, day: 1 },
    to: { arrival, day: 1 },
  });
  const stub = (pairs: Record<string, unknown[] | "fail">) => {
    vi.stubEnv("RAILRADAR_API_KEY", "rg_test_not_a_real_key");
    vi.stubEnv("RAILCORE_API_KEY", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      const pair = new URL(input).pathname.split("/").slice(-2).join("-");
      asked.push(pair);
      const trains = pairs[pair] ?? [];
      return trains === "fail"
        ? Response.json({ success: false }, { status: 429 })
        : Response.json({ success: true, data: { trains } });
    });
    return asked;
  };
  const query = { from: "AAA", to: "BBB", train: "", date: DATE, at: "06:00" };

  it("finds a change at a junction found by distance", async () => {
    stub({
      "AAA-JP": [item("11111", "07:00", "08:00")],
      "JP-BBB": [item("22222", "09:00", "11:00")],
    });
    const data = await getTripData(query, { others: ["JP", "ET"] });
    expect(planTrip(data, 0).routes[0]).toMatchObject({ kind: "split" });
  });

  it("tries a third junction only when the first two do not connect", async () => {
    const asked = stub({});
    await getTripData(query, { others: ["JP", "ET", "NGP"] });
    expect(asked).toContain("AAA-NGP");
  });

  it("asks about no junction when there are enough direct trains", async () => {
    const asked = stub({
      "AAA-BBB": ["07:00", "08:00", "09:00"].map((dep, i) => item(`1000${i}`, dep, "20:00")),
    });
    await getTripData(query, { others: ["JP"] });
    expect(asked).toEqual(["AAA-BBB"]);
  });

  it("keeps the direct trains when a junction search fails", async () => {
    stub({ "AAA-BBB": [item("11111", "07:00", "09:00")], "AAA-JP": "fail" });
    const data = await getTripData(query, { others: ["JP"] });
    expect(data).toMatchObject({ source: "live", direct: [{ no: "11111" }] });
  });
});

describe("leave-by countdown", () => {
  const train = (departs: number) => ({ train: "x", station: "y", departs: departs * 60_000 });

  it("keeps the boarding margin and the drive, and moves to the next train", () => {
    expect(leaveBy([train(100)], 30, 0)?.deadline).toBe(55 * 60_000);
    expect(leaveBy([train(40), train(100)], 30, 0)?.option.departs).toBe(100 * 60_000);
    expect(leaveBy([train(40)], 30, 0)).toBeNull();
  });
});

describe("calendar file", () => {
  const plan = {
    query: { from: "ULG", to: "GHY", train: "", date: DATE, at: "06:00" },
    legs: [leg("1", "ULG", "RNY", "07:00", "08:00"), leg("2", "RNY", "GHY", "09:00", "10:00")],
    arrivesAt: Date.parse(`${DATE}T10:00:00+05:30`),
    time: () => "07:00",
  };

  it("has an event and a reminder for each train, in UTC", () => {
    const file = calendarFile(planEvents(plan), 0);
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(file).toContain("DTSTART:20270306T013000Z");
    expect(file).toContain("TRIGGER:-PT60M");
    expect(file).toContain("TRIGGER:-PT15M");
  });

  it("folds long lines without cutting a letter in half", () => {
    const file = calendarFile([
      { id: "a", title: "ট্রেন, ".repeat(30), start: 0, end: 1, remindMin: 1, details: "a\nb;c" },
    ]);
    const bytes = file.split("\r\n").map((line) => new TextEncoder().encode(line).length);
    expect(Math.max(...bytes)).toBeLessThanOrEqual(75);
    expect(file.replace(/\r\n /g, "")).toContain(`SUMMARY:${"ট্রেন\\, ".repeat(30)}`);
    expect(file).toContain("DESCRIPTION:a\\nb\\;c");
  });
});

describe("recent trips", () => {
  const trip = (from: string) => ({ from, to: "GHY", train: "", fromName: from, toName: "Guwahati" });

  it("keeps the newest four, each once", () => {
    const list = ["A", "B", "C", "D", "E", "C"].reduce((all, f) => withTrip(all, trip(f)), parseTrips(""));
    expect(list.map((t) => t.from)).toEqual(["C", "E", "D", "B"]);
  });

  it("ignores what it did not write", () => {
    expect(parseTrips("{oops")).toEqual([]);
    expect(parseTrips('[{"from":1},null]')).toEqual([]);
  });
});

describe("nearest station", () => {
  const post = (body: unknown) =>
    POST(new Request("http://test/api/stations/nearest", { method: "POST", body: JSON.stringify(body) }));

  it("returns the closest first", async () => {
    const res = await post(at("ULG"));
    const { stations } = await res.json();
    expect(stations).toHaveLength(3);
    expect(stations[0]).toMatchObject({ code: "ULG", km: 0 });
  });

  it("rejects anything that is not a position", async () => {
    for (const bad of [{}, { lat: "1", lng: 2 }, { lat: 91, lng: 0 }, null]) {
      expect((await post(bad)).status).toBe(400);
    }
  });
});

describe("ticket prices", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  const KEY = "re_test_not_a_real_key";
  const ask = (reply: unknown, status = 200, query = "train=15614&from=RNY&to=GHY") => {
    vi.stubEnv("IRCTC_API_KEY", KEY);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      void url;
      void init;
      return Response.json(reply, { status });
    });
    vi.stubGlobal("fetch", fetchMock);
    return { fetchMock, response: fare(new Request(`http://test/api/fare?${query}`)) };
  };

  it("lists classes, cheapest first, with the key in a header only", async () => {
    const { fetchMock, response } = ask({
      success: true,
      fares: [
        { class: "3A", className: "Third AC", totalFare: 505 },
        { class: "SL", className: "Sleeper", totalFare: 145 },
        { class: "1A", totalFare: 0 },
      ],
    });
    expect(await (await response).json()).toEqual({
      fares: [
        { code: "SL", name: "Sleeper", rupees: 145 },
        { code: "3A", name: "Third AC", rupees: 505 },
      ],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).not.toContain(KEY);
    expect(init.headers).toMatchObject({ "x-api-key": KEY });
  });

  it("says when a train is unreserved", async () => {
    const { response } = ask({ success: false, code: "UNRESERVED_TRAIN" }, 400);
    expect(await (await response).json()).toEqual({ fares: [], unreserved: true });
  });

  it("hides the key and the details when the service fails", async () => {
    const res = await ask({ success: false }, 503).response;
    expect(res.status).toBe(502);
    expect(JSON.stringify([await res.json(), vi.mocked(console.warn).mock.calls])).not.toContain(KEY);
  });

  it("rejects a train number that could change the address", async () => {
    const { fetchMock, response } = ask({}, 200, "train=../pnr&from=RNY&to=GHY");
    expect((await response).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("rate limits", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const headers = (ip: string) => ({ "x-forwarded-for": `${ip}, 10.0.0.1` });
  const from = (ip: string) => new Request("http://test/api", { headers: headers(ip) });
  const rule = { name: "t", client: [{ limit: 2, seconds: 60 }], everyone: { limit: 3, seconds: 60 } };

  it("refuses one visitor over the limit, then lets them back", () => {
    expect([1, 2].map(() => limited(from("1.1.1.1"), rule, 0))).toEqual([null, null]);
    const refused = limited(from("1.1.1.1"), rule, 1000);
    expect(refused?.status).toBe(429);
    expect(refused?.headers.get("Retry-After")).toBe("59");
    expect(limited(from("1.1.1.1"), rule, 60_000)).toBeNull();
  });

  it("caps everyone together, so changing address does not get round it", () => {
    const replies = ["2", "3", "4", "5"].map((ip) => limited(from(ip), rule, 200_000));
    expect(replies.map((r) => r?.status ?? 200)).toEqual([200, 200, 200, 429]);
  });

  it("limits a route", async () => {
    vi.stubEnv("IRCTC_API_KEY", "re_test_not_a_real_key");
    vi.stubGlobal("fetch", async () => Response.json({ success: true, fares: [] }));
    const url = "http://test/api/fare?train=15614&from=RNY&to=GHY";
    const statuses = [];
    for (let i = 0; i <= LIMITS.fare.client[0].limit; i++) {
      statuses.push((await fare(new Request(url, { headers: headers("9.9.9.9") }))).status);
    }
    expect(statuses.slice(-2)).toEqual([200, 429]);
  });
});
