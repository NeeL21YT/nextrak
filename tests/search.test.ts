import { describe, expect, it } from "vitest";
import { demoQuery } from "../lib/demo";
import { sampleTripData } from "../lib/sample";
import { planTrip } from "../lib/search";
import type { Leg, TripData } from "../lib/types";
import { verdictFor } from "../lib/verdict";

const DATE = "2026-12-26"; // Saturday
const iso = (hhmm: string, date = DATE) => `${date}T${hhmm}:00+05:30`;
const leg = (no: string, from: string, to: string, dep: string, arr: string, delayMin = 0): Leg => ({
  no, name: no, from, to, delayMin, source: "sample",
  dep: dep.includes("T") ? dep : iso(dep),
  arr: arr.includes("T") ? arr : iso(arr),
});
const data = (part: Partial<TripData>): TripData => ({
  query: demoQuery(DATE), // ready at 06:00
  original: null,
  direct: [],
  toJunction: [],
  fromJunction: [],
  source: "sample",
  updatedAt: iso("06:00"),
  ...part,
});
const names = (d: TripData, delay = 0) =>
  planTrip(d, delay).routes.map((r) => r.legs.map((l) => l.no).join("+"));

describe("verdict", () => {
  it.each([
    [46, "safe"], [45, "safe"], [44, "tight"], [30, "tight"],
    [15, "tight"], [14, "missed"], [0, "missed"], [-5, "missed"],
  ])("%i minutes is %s", (buffer, verdict) => expect(verdictFor(buffer)).toBe(verdict));

  it.each([
    ["06:15", 15, "tight"],
    ["06:30", 30, "tight"],
    ["06:45", 45, "safe"],
  ])("original leaving %s has a %i minute buffer", (dep, bufferMin, verdict) => {
    const plan = planTrip(data({ original: leg("15816", "ULG", "GHY", dep, "09:00") }), 0);
    expect(plan.original).toMatchObject({ bufferMin, verdict });
  });

  it("recommends boarding and connection buffers from exactly 30 minutes", () => {
    const d = data({
      direct: [
        leg("S-001", "ULG", "GHY", "06:15", "09:00"),
        leg("S-002", "ULG", "GHY", "06:30", "09:30"),
        leg("S-003", "ULG", "GHY", "06:45", "10:00"),
      ],
      toJunction: [leg("S-010", "ULG", "RNY", "06:45", "08:00")],
      fromJunction: [
        leg("S-020", "RNY", "GHY", "08:15", "09:15"),
        leg("S-021", "RNY", "GHY", "08:30", "09:45"),
      ],
    });
    expect(names(d)).toEqual(["S-002", "S-003", "S-010+S-021"]);
    const [a, b, c] = planTrip(d, 0).routes;
    expect([a.verdict, b.verdict]).toEqual(["tight", "safe"]);
    expect(c).toMatchObject({ boardBufferMin: 45, connectBufferMin: 30, verdict: "tight" });
  });
});

describe("planTrip", () => {
  it("handles arrival after midnight", () => {
    const d = data({
      direct: [
        leg("S-001", "ULG", "GHY", "22:00", iso("01:30", "2026-12-27")),
        leg("S-002", "ULG", "GHY", "20:00", "23:50"),
      ],
      toJunction: [leg("S-010", "ULG", "RNY", "22:30", "23:45")],
      fromJunction: [
        leg("S-019", "RNY", "GHY", "00:30", "01:30"), // earlier the same day: already gone
        leg("S-020", "RNY", "GHY", iso("00:30", "2026-12-27"), iso("01:40", "2026-12-27")),
      ],
    });
    expect(names(d)).toEqual(["S-002", "S-001", "S-010+S-020"]);
    expect(planTrip(d, 0).routes[2].connectBufferMin).toBe(45);
  });

  it("applies the second train's own delay to the connection", () => {
    const base = { toJunction: [leg("S-010", "ULG", "RNY", "07:00", "08:00", 20)] };
    const onTime = data({ ...base, fromJunction: [leg("S-020", "RNY", "GHY", "08:40", "09:40")] });
    expect(names(onTime)).toEqual([]); // only 20 minutes to change
    const late = data({ ...base, fromJunction: [leg("S-020", "RNY", "GHY", "08:40", "09:40", 25)] });
    expect(planTrip(late, 0).routes[0]).toMatchObject({ connectBufferMin: 45, verdict: "safe" });
  });

  it("never offers the original, or the same train twice in a split", () => {
    const d = data({
      direct: [leg("15816", "ULG", "GHY", "07:00", "09:00")],
      toJunction: [leg("S-010", "ULG", "RNY", "07:00", "08:00")],
      fromJunction: [
        leg("S-010", "RNY", "GHY", "09:00", "10:00"),
        leg("15816", "RNY", "GHY", "09:00", "10:00"),
      ],
    });
    expect(names(d)).toEqual([]);
  });

  it("skips a change of trains that a direct service already beats", () => {
    const d = data({
      direct: [leg("S-001", "ULG", "GHY", "07:00", "10:00")],
      toJunction: [leg("S-001", "ULG", "RNY", "07:00", "08:00")],
      fromJunction: [leg("S-020", "RNY", "GHY", "09:00", "10:30")],
    });
    expect(names(d)).toEqual(["S-001"]);
  });

  it("fills all three slots with direct trains when there is no split", () => {
    const d = data({
      direct: ["07:00", "08:00", "09:00", "10:00"].map((t, i) => leg(`S-00${i}`, "ULG", "GHY", t, "12:00")),
    });
    expect(names(d)).toHaveLength(3);
  });

  it("returns nothing when there is no route", () => {
    const plan = planTrip(data({}), 0);
    expect(plan.original).toBeNull();
    expect(plan.routes).toEqual([]);
  });
});

describe("sample data", () => {
  const demo = sampleTripData(demoQuery(DATE));

  it("tells the demo story as the delay slider moves", () => {
    expect(planTrip(demo, 0).original?.verdict).toBe("safe");
    expect(planTrip(demo, 30).original?.verdict).toBe("tight");
    expect(planTrip(demo, 60).original?.verdict).toBe("missed");
    for (let delay = 0; delay <= 180; delay++) {
      const { routes } = planTrip(demo, delay);
      expect(routes.map((r) => r.kind)).toEqual(["direct", "direct", "split"]);
      expect(routes.every((r) => r.verdict !== "missed")).toBe(true);
    }
  });

  it("uses fictional numbers for everything except the original", () => {
    const backups = [...demo.direct, ...demo.toJunction, ...demo.fromJunction];
    expect(demo.original?.no).toBe("15816");
    expect(backups.filter((l) => l.no !== "15816").every((l) => l.no.startsWith("S-"))).toBe(true);
  });

  it("drops trains that do not run that day", () => {
    const numbers = (date: string) => sampleTripData(demoQuery(date)).direct.map((l) => l.no);
    expect(numbers(DATE)).not.toContain("S-104"); // weekdays only
    expect(numbers("2026-12-28")).toContain("S-104");
    const query = { ...demoQuery(DATE), train: "S-104" };
    expect(sampleTripData(query).original).toBeNull();
  });

  it("judges the running day by the train's start date", () => {
    // S-303 starts Mon/Wed/Fri and reaches Rangiya the next day.
    const onDay = sampleTripData(demoQuery("2026-12-29")).fromJunction // Tuesday
      .filter((l) => l.no === "S-303")
      .map((l) => l.dep);
    expect(onDay).toEqual([iso("15:00", "2026-12-29")]);
  });

  it("puts overnight arrivals on the next date", () => {
    const night = demo.direct.find((l) => l.no === "S-103");
    expect(night?.arr).toBe(iso("01:50", "2026-12-27"));
  });

  it("gives empty results for an unknown route", () => {
    const d = sampleTripData({ ...demoQuery(DATE), from: "NDLS", to: "BCT" });
    expect([d.original, d.direct, d.toJunction, d.fromJunction]).toEqual([null, [], [], []]);
  });
});

describe("options the delay outruns", () => {
  const d = data({
    direct: [
      leg("S-001", "ULG", "GHY", "06:40", "09:00"),
      leg("S-002", "ULG", "GHY", "08:00", "11:00"),
    ],
  });
  const verdicts = (delay: number) =>
    planTrip(d, delay).routes.map((r) => [r.legs[0].no, r.verdict]);

  it("stays listed: tight in place, then missed at the bottom", () => {
    expect(verdicts(20)).toEqual([["S-001", "tight"], ["S-002", "safe"]]);
    expect(verdicts(90)).toEqual([["S-002", "tight"], ["S-001", "missed"]]);
  });

  it("keeps a road-then-train option when there is no later train", () => {
    const road = data({
      fromJunction: [leg("S-009", "RNY", "GHY", "08:00", "09:00")],
      road: { toJunction: { km: 50, minutes: 60, source: "estimate" } },
    });
    expect(planTrip(road, 0).road[0]).toMatchObject({ verdict: "safe" });
    expect(planTrip(road, 90).road[0]).toMatchObject({ verdict: "missed", bufferMin: -30 });
  });
});
