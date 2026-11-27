import { describe, expect, it } from "vitest";
import { dict, DICTS, langOf } from "@/lib/i18n";
import { daysLabel } from "@/lib/view";
import { readableDate, when } from "@/lib/work";
import { formatTokens } from "@/lib/documents";

/** Every key of a dictionary, functions included: `today.title`, `days.toDue`… */
function keys(o: object, prefix = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

describe("language", () => {
  it("is the cookie when it holds a known language, otherwise the browser's", () => {
    expect(langOf("it", "en-US,en;q=0.9")).toBe("it");
    expect(langOf("en", "it-IT")).toBe("en");
    expect(langOf("xx", "it-IT,it;q=0.9")).toBe("it");
    expect(langOf(undefined, "de-DE,fr;q=0.8")).toBe("en");
    expect(langOf(undefined, null)).toBe("en");
  });

  it("has the same texts in every language", () => {
    const en = keys(DICTS.en).sort();
    for (const d of Object.values(DICTS)) expect(keys(d).sort()).toEqual(en);
  });

  it("reaches the label functions", () => {
    expect(daysLabel(-3, "it")).toBe("scaduta da 3 giorni");
    expect(daysLabel(-3)).toBe("3 days overdue");
    expect(when(2, "it")).toBe("tra 2 giorni");
    expect(readableDate("2026-11-26", "it")).toBe("26 nov 2026");
    expect(formatTokens(4210, "it")).toBe("4,2k token");
    expect(dict("it").category.done).toBe("fatto");
  });
});
