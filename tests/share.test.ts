import { describe, expect, it } from "vitest";
import { timeIST } from "../components/format";
import { planMessage, planTicket } from "../components/share";
import { demoQuery } from "../lib/demo";
import type { Leg } from "../lib/types";

const DATE = "2026-12-26";
const at = (time: string, date = DATE) => `${date}T${time}:00+05:30`;
const leg: Leg = {
  no: "15896", name: "Rangiya Express", from: "ULG", to: "GHY",
  dep: at("16:20"), arr: at("23:50"), delayMin: 30, source: "live",
};
const message = (part: Partial<Leg> = {}) =>
  planMessage({
    query: demoQuery(DATE),
    legs: [{ ...leg, ...part }],
    arrivesAt: Date.parse(at("00:20", "2026-12-27")),
    time: timeIST,
  });

describe("share my plan", () => {
  it("gives expected times, and the day when it rolls over", () => {
    expect(message()).toContain("15896 Rangiya Express\nUdalguri 16:50 → Guwahati 00:20 on");
    expect(message()).toMatch(/\n\nReaching Guwahati around 00:20 on .*27.*\n\n/);
    expect(message()).not.toContain("Sample");
  });

  it("says so when the times are sample ones", () => {
    expect(message({ source: "sample" })).toContain("Sample train times, not real ones");
  });

  it("lays out a drive and a train for the ticket, with the wait between", () => {
    const ticket = planTicket({
      query: demoQuery(DATE),
      legs: [{ ...leg, from: "RNY", delayMin: 0 }],
      road: { leg: { km: 100, minutes: 60, source: "estimate" }, leavesAt: Date.parse(at("15:00")), to: "RNY" },
      arrivesAt: Date.parse(at("23:50")),
      time: timeIST,
    });
    expect(ticket.reach).toMatchObject({ station: "Guwahati", time: "23:50", day: null });
    expect(ticket.segments.map((s) => s.title)).toEqual(["By road, about 100 km", "15896 Rangiya Express"]);
    expect(ticket.segments[1].before).toBe("Change at Rangiya, 20 min wait");
  });

  it("describes a drive all the way", () => {
    const text = planMessage({
      query: demoQuery(DATE),
      legs: [],
      road: { leg: { km: 105.4, minutes: 87, source: "estimate" }, leavesAt: Date.parse(at("15:20")), to: "GHY" },
      arrivesAt: Date.parse(at("16:47")),
      time: timeIST,
    });
    expect(text).toContain("By road, about 105 km\nUdalguri 15:20 → Guwahati 16:47");
    expect(text).toContain("Reaching Guwahati around 16:47");
  });
});
