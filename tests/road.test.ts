import { describe, expect, it } from "vitest";
import { planTrip } from "../lib/search";
import type { Leg, TripData } from "../lib/types";

const at = (hhmm: string) => `2026-12-26T${hhmm}:00+05:30`;
const leg = (no: string, dep: string, arr: string): Leg => ({
  no,
  name: no,
  from: "RNY",
  to: "GHY",
  dep: at(dep),
  arr: at(arr),
  delayMin: 0,
  source: "sample",
});

const data = (fromJunction: Leg[], road: TripData["road"]): TripData => ({
  query: { from: "ULG", to: "GHY", train: "15816", date: "2026-12-26", at: "06:00" },
  original: null,
  direct: [],
  toJunction: [],
  fromJunction,
  source: "sample",
  updatedAt: at("06:00"),
  road,
});

const road = {
  toDestination: { km: 105, minutes: 90, source: "estimate" as const },
  toJunction: { km: 100, minutes: 80, source: "estimate" as const },
};

describe("road options", () => {
  it("offers road then train before road all the way", () => {
    const plan = planTrip(data([leg("S-1", "08:00", "09:00")], road), 0);
    expect(plan.road.map((o) => o.kind)).toEqual(["road-train", "road"]);
    // Reaches Rangiya at 07:20, so 40 minutes before the 08:00 train.
    expect(plan.road[0]).toMatchObject({ bufferMin: 40, verdict: "tight" });
    expect(plan.road[1].arrivesAt).toBe(Date.parse(at("07:30")));
  });

  it("needs 30 minutes at the junction, and takes the earliest arrival", () => {
    const trains = [leg("S-1", "07:49", "08:30"), leg("S-2", "09:00", "11:00"), leg("S-3", "07:50", "09:00")];
    expect(planTrip(data(trains, road), 0).road[0]).toMatchObject({ leg: { no: "S-3" }, bufferMin: 30 });
  });

  it("moves with the passenger's delay and never uses the original train", () => {
    const trains = [leg("15816", "09:00", "10:00"), leg("S-1", "08:00", "09:00")];
    const plan = planTrip(data(trains, road), 30);
    // S-1 is now missed: it stays listed, below the option that still works.
    expect(plan.road.map((o) => o.kind)).toEqual(["road", "road-train"]);
    expect(plan.road[0].arrivesAt).toBe(Date.parse(at("08:00")));
    expect(plan.road[1]).toMatchObject({ leg: { no: "S-1" }, verdict: "missed" });
  });

  it("offers nothing without road data", () => {
    expect(planTrip(data([leg("S-1", "08:00", "09:00")], undefined), 0).road).toEqual([]);
  });
});
