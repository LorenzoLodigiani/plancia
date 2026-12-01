import { describe, expect, it } from "vitest";
import type { Item } from "../src/model.ts";
import { matches } from "../src/query.ts";

const item = (fields: Record<string, unknown>, title = "Limit pricing on annual plans"): Item => ({ key: "decision:D2", type: "decision", id: "D2", title, status: "taken", fields, path: "decisions.md", line: 3, endLine: 3, area: null, section: null });

describe("matches", () => {
  it("reads status, type, id and the item's own fields", () => {
    expect(matches(item({ owner: "Dev Patel" }), "owner~dev")).toBe(true);
    expect(matches(item({}), "status=taken")).toBe(true);
    expect(matches(item({}), "id=D2")).toBe(true);
    expect(matches(item({}), "type=task")).toBe(false);
  });

  it("reads the title, which tables keep under their own column name", () => {
    expect(matches(item({ decision: "Limit pricing on annual plans" }), "title~pricing")).toBe(true);
    expect(matches(item({}), "titolo~annual")).toBe(true);
    // A field called title wins over the item's title.
    expect(matches(item({ title: "Other" }), "title~pricing")).toBe(false);
  });

  it("lets nothing through for a field the item does not have, or a malformed filter", () => {
    expect(matches(item({}), "owner~dev")).toBe(false);
    expect(matches(item({}), "pricing")).toBe(false);
  });
});
