import { afterEach, describe, expect, it, vi } from "vitest";
import { prefillTime } from "../lib/demo";
import { arrivalIST, roadRoute, straightLineKm } from "../lib/geo";
import { searchStationList } from "../lib/station-search";
import coords from "../lib/station-coords.json";
import extra from "../lib/stations-extra.json";
import saved from "../lib/stations.json";
import { searchesJunction } from "../lib/stations";

afterEach(() => vi.unstubAllGlobals());

const list = [
  { code: "NDLS", name: "New Delhi" },
  { code: "ULG", name: "Udalguri" },
  { code: "DLI", name: "Delhi" },
];

describe("station search", () => {
  it("has a clean saved list that includes the demo stations", () => {
    const codes = saved.map(([code]) => code);
    expect(codes).toEqual(expect.arrayContaining(["ULG", "RNY", "GHY", "KYQ", "RPAN"]));
    expect(new Set(codes).size).toBe(codes.length);
    expect(saved.every(([code, name]) => /^[A-Z]{1,7}$/.test(code) && name)).toBe(true);
  });

  it("adds Dekargaon and other stations without repeating any", () => {
    const codes = [...saved, ...extra].map(([code]) => code);
    expect(extra.map(([code]) => code)).toContain("DKGN");
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("has saved coordinates for the demo stations, within 1 km of RailRadar's", () => {
    const railRadar = {
      ULG: [26.74457, 92.09828],
      RNY: [26.44722, 91.60653],
      GHY: [26.1821, 91.75023],
      TNL: [26.65697, 91.90642],
    };
    for (const [code, [lat, lng]] of Object.entries(railRadar)) {
      const [a, b] = coords[code as keyof typeof railRadar];
      expect(straightLineKm({ lat: a, lng: b }, { lat, lng })).toBeLessThan(1);
    }
  });

  it("puts an exact code first, then names that start with the query", () => {
    expect(searchStationList(list, "dli")[0].code).toBe("DLI");
    expect(searchStationList(list, "del").map((s) => s.code)).toEqual(["DLI", "NDLS"]);
    expect(searchStationList(list, "  ")).toEqual([]);
  });

  it("searches changes of train only on the Udalguri to Guwahati line", () => {
    expect(searchesJunction("ULG", "GHY")).toBe(true);
    expect(searchesJunction("NDLS", "DLI")).toBe(false);
    expect(searchesJunction("RNY", "GHY")).toBe(false);
  });
});

describe("distance", () => {
  it("measures a straight line", () => {
    const km = straightLineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(km).toBeCloseTo(111.2, 0);
  });

  it("reads OSRM's meters and seconds, and returns null when it fails", async () => {
    const here = { lat: 26, lng: 92 };
    vi.stubGlobal("fetch", async () =>
      Response.json({ code: "Ok", routes: [{ distance: 12400, duration: 1290 }] }),
    );
    expect(await roadRoute(here, here)).toEqual({ km: 12.4, minutes: 22 });
    vi.stubGlobal("fetch", async () => Response.json({ code: "NoRoute" }));
    expect(await roadRoute(here, here)).toBeNull();
  });

  it("rounds the arrival up and rolls past midnight in India", () => {
    const now = Date.parse("2026-12-26T23:50:00+05:30");
    expect(arrivalIST(12, now)).toEqual({ date: "2026-12-27", at: "00:05" });
  });
});

describe("past times", () => {
  it("moves a prefilled time that has passed to the next 5 minutes", () => {
    expect(prefillTime("06:00")).toBe("06:00");
    expect(prefillTime("06:00", "05:30")).toBe("06:00");
    expect(prefillTime("06:00", "14:02")).toBe("14:05");
    expect(prefillTime("06:00", "23:58")).toBe("23:58");
  });
});
