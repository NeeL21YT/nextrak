import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/routes/route";
import { demoQuery } from "../lib/demo";
import { FALLBACK_NOTICE, getTripData, MAX_LIVE_LOOKUPS, PARTIAL_NOTICE } from "../lib/railradar";
import { departureState } from "../components/format";
import { planTrip } from "../lib/search";
import { listTrains, RAILCORE_NOTICE } from "../lib/railradar";
import { matchTrains } from "../lib/train-search";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const KEY = "rg_test_not_a_real_key";
const DATE = "2026-12-26"; // Saturday

const json = (body: unknown, status = 200) => Response.json(body, { status });
const train = (number: string, departure: string, arrival: string, extra = {}) => ({
  train: { number, name: `Train ${number}`, runDays: ["sat"], ...extra },
  from: { departure, day: 1 },
  to: { arrival, day: 1 },
});
const between = (trains: unknown[]) => json({ success: true, data: { trains } });
const live = (delayMinutes: number, route: unknown[] = []) =>
  json({ success: true, data: { delayMinutes, status: "running", route } });

/** Answers each upstream URL; `liveReply` handles the live-status ones. */
function upstream(liveReply: (no: string) => Response = () => live(0)) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const liveMatch = url.pathname.match(/trains\/(\w+)\/live$/);
    if (liveMatch) return liveReply(liveMatch[1]);
    if (/trains\/\d{5}$/.test(url.pathname)) {
      const source = url.pathname.endsWith("15816") ? "Dekargaon" : "Udalguri";
      return Response.json({
        success: true,
        data: { train: { source: { name: source }, destination: { name: "Guwahati" } } },
      });
    }
    const pair = url.pathname.split("/").slice(-2).join("-");
    if (pair === "ULG-GHY") {
      return between([
        train("15816", "07:00", "09:45"),
        train("11111", "09:40", "12:55"),
        train("22222", "10:00", "13:00", { runDays: ["mon"] }), // not running Saturday
      ]);
    }
    if (pair === "ULG-RNY") return between([train("33333", "09:45", "11:00")]);
    if (pair === "RNY-GHY") return between([train("44444", "11:45", "12:45")]);
    return between([]);
  });
}

beforeEach(() => {
  vi.stubEnv("RAILRADAR_API_KEY", KEY);
  vi.stubEnv("RAILCORE_API_KEY", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${DATE}T06:00:00+05:30`));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("live client", () => {
  it("maps schedules and delays, and filters by running day", async () => {
    const fetchMock = upstream((no) => live(no === "44444" ? 10 : 0));
    vi.stubGlobal("fetch", fetchMock);
    const data = await getTripData(demoQuery(DATE));

    expect(data.source).toBe("live");
    expect(data.notice).toBeUndefined();
    expect(data.original).toMatchObject({ no: "15816", dep: `${DATE}T07:00:00+05:30` });
    expect(data.direct.map((l) => l.no)).not.toContain("22222");
    expect(data.fromJunction[0].delayMin).toBe(10);
    expect(planTrip(data, 0).routes.map((r) => r.kind)).toEqual(["direct", "split"]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.railradar.in/v1/trains/between/ULG/GHY?date=${DATE}`);
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${KEY}` });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const liveCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes("/live"));
    expect(liveCalls.length).toBeLessThanOrEqual(MAX_LIVE_LOOKUPS);
    expect(fetchMock.mock.calls).toHaveLength(5 + liveCalls.length);
  });

  it("uses the departure delay once a train has left the boarding station", async () => {
    vi.stubGlobal("fetch", upstream(() =>
      live(60, [{ stationCode: "ULG", actualDeparture: "x", delayDeparture: 2 }]),
    ));
    expect((await getTripData(demoQuery(DATE))).original?.delayMin).toBe(2);
  });

  it("keeps the live schedule when a train has no live status", async () => {
    vi.stubGlobal("fetch", upstream(() =>
      json({ success: false, error: { code: "LIVE_DATA_UNAVAILABLE" } }, 404),
    ));
    const data = await getTripData(demoQuery(DATE));
    expect(data).toMatchObject({ source: "live", notice: PARTIAL_NOTICE });
  });

  it("asks for no live status on a future date", async () => {
    const fetchMock = upstream();
    vi.stubGlobal("fetch", fetchMock);
    await getTripData(demoQuery("2027-01-02")); // a later Saturday
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/live"))).toBe(false);
  });

  it.each([
    ["timeout", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
    ["daily or monthly limit (429)", async () =>
      json({ success: false, error: { code: "TOO_MANY_REQUESTS" } }, 429)],
    ["bad body", async () => new Response("<html>oops</html>", { status: 200 })],
    ["unknown shape", async () => between([{ surprise: true }])],
  ])("falls back to sample data on %s", async (_label, reply) => {
    vi.stubGlobal("fetch", vi.fn(reply));
    const data = await getTripData(demoQuery(DATE));
    expect(data).toMatchObject({ source: "sample", notice: FALLBACK_NOTICE });
    expect(data.original?.no).toBe("15816");
    expect(JSON.stringify([data, vi.mocked(console.warn).mock.calls])).not.toContain(KEY);
  });

  it("falls back when only the live status calls hit the limit", async () => {
    vi.stubGlobal("fetch", upstream(() => json({ success: false }, 429)));
    expect((await getTripData(demoQuery(DATE))).source).toBe("sample");
  });

  it("does not call out without a key", async () => {
    vi.stubEnv("RAILRADAR_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await getTripData(demoQuery(DATE))).source).toBe("sample");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns empty results, not sample trains, when there is no route", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      json({ success: false, error: { code: "STATION_NOT_FOUND" } }, 404),
    ));
    const data = await getTripData({ ...demoQuery(DATE), from: "AAA", to: "BBB" });
    expect(data.source).toBe("live");
    expect(planTrip(data, 0)).toMatchObject({ original: null, routes: [] });
  });
});

describe("GET /api/routes", () => {
  const good = { ...demoQuery(DATE) };
  const call = (params: Record<string, string>) =>
    GET(new Request(`http://test/api/routes?${new URLSearchParams(params)}`));

  it("returns TripData", async () => {
    vi.stubEnv("RAILRADAR_API_KEY", "");
    // No network in tests: the map service is down, so saved road estimates are used.
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    const res = await call(good);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      query: good,
      source: "sample",
      road: { toDestination: { source: "estimate" }, toJunction: { source: "estimate" } },
    });
  });

  it.each([
    ["from", ""], ["from", "ulg"], ["from", "../x"], ["to", "GHY?a=1"], ["to", "ULG"],
    ["train", "15816/live"], ["date", "2026-02-30"], ["date", "26-12-2026"],
    ["at", "24:00"], ["at", "6:00"],
  ])("rejects %s=%j", async (name, value) => {
    const res = await call({ ...good, [name]: value });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });
});

describe("RailCore backup", () => {
  const CORE_KEY = "rc_test_not_a_real_key";
  const coreTrain = (no: string, departure_time: string, duration_minutes: number) => ({
    train_number: no,
    train_name: `Train ${no}`,
    departure_time,
    duration_minutes,
  });

  /** RailRadar is out of quota; RailCore answers with `reply`. */
  const stub = (reply: (pair: string) => Response) => {
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      void init;
      if (url.hostname === "api.railradar.in") return json({ success: false }, 429);
      return reply(`${url.searchParams.get("from")}-${url.searchParams.get("to")}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };
  const trains = (list: unknown[]) => json({ success: true, data: { trains: list } });
  const none = () => json({ success: false, error: { code: "NO_TRAINS_FOUND" } }, 404);

  beforeEach(() => vi.stubEnv("RAILCORE_API_KEY", CORE_KEY));

  it("is used when RailRadar fails, and handles overnight arrivals", async () => {
    const fetchMock = stub((pair) =>
      pair === "ULG-GHY" ? trains([coreTrain("15816", "23:30", 244)]) : none(),
    );
    const data = await getTripData(demoQuery(DATE));

    expect(data).toMatchObject({ source: "live", provider: "RailCore", notice: RAILCORE_NOTICE });
    expect(data.original).toMatchObject({
      dep: `${DATE}T23:30:00+05:30`,
      arr: "2026-12-27T03:34:00+05:30",
      delayMin: 0,
    });
    const [url, init] = fetchMock.mock.calls.find(([u]) => String(u).includes("railcore"))!;
    expect(String(url)).toContain("https://ir.railcore.tech/v1/routes/trains?from=ULG");
    expect(String(url)).not.toContain(CORE_KEY);
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${CORE_KEY}` });
  });

  it("is used when there is no RailRadar key", async () => {
    vi.stubEnv("RAILRADAR_API_KEY", "");
    const fetchMock = stub(() => none());
    const data = await getTripData(demoQuery(DATE));
    expect(data).toMatchObject({ provider: "RailCore", direct: [] });
    expect(fetchMock.mock.calls.every(([u]) => String(u).includes("railcore"))).toBe(true);
  });

  it("falls back to sample data when both fail", async () => {
    stub(() => json({ success: false, error: { code: "CREDITS_EXHAUSTED" } }, 402));
    const data = await getTripData(demoQuery(DATE));
    expect(data).toMatchObject({ source: "sample", notice: FALLBACK_NOTICE });
  });

  it("does not send the key to an unencrypted address", async () => {
    vi.stubEnv("RAILRADAR_API_KEY", "");
    vi.stubEnv("RAILCORE_BASE_URL", "http://example.test/v1");
    const fetchMock = stub(() => none());
    expect((await getTripData(demoQuery(DATE))).source).toBe("sample");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("optional train number", () => {
  it("returns the trains without picking one as the passenger's", async () => {
    vi.stubGlobal("fetch", upstream());
    const res = await GET(
      new Request(`http://test/api/routes?from=ULG&to=GHY&train=&date=${DATE}&at=06:00`),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.original).toBeNull();
    expect(planTrip(data, 0).routes.map((r) => r.legs[0].no)).toContain("15816");
  });
});

describe("train list", () => {
  it("lists trains running that day with one request", async () => {
    const fetchMock = upstream();
    vi.stubGlobal("fetch", fetchMock);
    const { trains, sample } = await listTrains("ULG", "GHY", DATE);
    expect(sample).toBe(false);
    expect(trains.map((t) => t.no)).toEqual(["15816", "11111"]); // 22222 runs Mondays
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("finds a train by the town it starts from", async () => {
    vi.stubGlobal("fetch", upstream());
    const { trains } = await listTrains("ULG", "GHY", DATE, true);
    expect(trains[0].ends).toBe("Dekargaon to Guwahati");
    expect(matchTrains(trains, "dek").map((t) => t.no)).toEqual(["15816"]);
  });

  it("offers sample trains without a key", async () => {
    vi.stubEnv("RAILRADAR_API_KEY", "");
    const { trains, sample } = await listTrains("ULG", "GHY", DATE);
    expect(sample).toBe(true);
    expect(trains.map((t) => t.no)).toContain("15816");
  });

  it("matches a name, part of a name or a number", () => {
    const trains = [
      { no: "15816", name: "Guwahati Intercity Express" },
      { no: "15614", name: "Guwahati LACHIT EXPRESS" },
    ];
    expect(matchTrains(trains, "lachit").map((t) => t.no)).toEqual(["15614"]);
    expect(matchTrains(trains, "inter guw").map((t) => t.no)).toEqual(["15816"]);
    expect(matchTrains(trains, "158").map((t) => t.no)).toEqual(["15816"]);
    expect(matchTrains(trains, "")).toHaveLength(2);
  });
});

describe("departed trains", () => {
  it("marks a train as departed only when live data saw it leave", async () => {
    const seen = [{ stationCode: "ULG", actualDeparture: `${DATE}T07:45:00+05:30`, delayDeparture: 45 }];
    vi.stubGlobal("fetch", upstream((no) => (no === "15816" ? live(45, seen) : live(5))));
    const data = await getTripData(demoQuery(DATE));
    expect(data.original).toMatchObject({ departed: true, delayMin: 45 });
    expect(data.direct.find((leg) => leg.no === "11111")?.departed).toBeUndefined();
  });

  it("says due, not left, when only the time has passed", () => {
    expect(departureState(true, 100, 200)).toBe("left");
    expect(departureState(undefined, 100, 200)).toBe("due");
    expect(departureState(undefined, 300, 200)).toBe("expected");
  });
});
