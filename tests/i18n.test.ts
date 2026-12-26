import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import keys from "../lib/i18n/keys.json";
import { LANGUAGES, translate } from "../lib/i18n";

const marks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();

describe("translations", () => {
  it("fills markers, and falls back to English", () => {
    expect(translate(undefined, "{m} min", { m: 5 })).toBe("5 min");
    expect(translate({ "{m} min": "{m} मिनट" }, "{m} min", { m: 5 })).toBe("5 मिनट");
    expect(translate({}, "From")).toBe("From");
  });

  it.each(LANGUAGES.filter((l) => l.code !== "en").map((l) => l.code))(
    "%s has every sentence with the same markers",
    (code) => {
      const path = `lib/i18n/${code}.json`;
      expect(existsSync(path)).toBe(true);
      const dict: Record<string, string> = JSON.parse(readFileSync(path, "utf8"));
      expect(keys.filter((key) => !dict[key]?.trim())).toEqual([]);
      expect(keys.filter((key) => marks(dict[key]) !== marks(key))).toEqual([]);
    },
  );
});
