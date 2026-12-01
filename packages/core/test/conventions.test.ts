import { describe, expect, it } from "vitest";
import { statusKind } from "../src/conventions.ts";

describe("statusKind", () => {
  it("reads the built-in words in English and Italian", () => {
    expect(statusKind("done")).toBe("done");
    expect(statusKind("Presa")).toBe("done");
    expect(statusKind("in corso")).toBe("inProgress");
    expect(statusKind("blocked")).toBe("blocked");
    expect(statusKind("aperta")).toBe("open");
    expect(statusKind("to do")).toBe("todo");
    expect(statusKind("")).toBe("todo");
  });

  it("gives a status that starts with a word the kind of that word", () => {
    expect(statusKind("superseded by D22")).toBe("done");
    expect(statusKind("sostituita da D9")).toBe("done");
    expect(statusKind("done: 2026-03-14")).toBe("done");
    expect(statusKind("blocked (waiting on D6)")).toBe("blocked");
    expect(statusKind("open, to discuss")).toBe("open");
  });

  it("never matches inside a word", () => {
    expect(statusKind("openly discussed")).toBe("todo");
    expect(statusKind("doings")).toBe("todo");
    expect(statusKind("takenover")).toBe("todo");
  });

  it("reads the project's words the same way, before the built-in ones", () => {
    const words = { done: ["signed"], in_progress: ["quote"], blocked: ["waiting"] };
    expect(statusKind("signed", words)).toBe("done");
    expect(statusKind("Signed on 2026-11-02", words)).toBe("done");
    expect(statusKind("quote sent", words)).toBe("inProgress");
    expect(statusKind("waiting for the bank", words)).toBe("blocked");
    expect(statusKind("signedup", words)).toBe("todo");
  });
});

describe("parseDueDate", () => {
  it("refuses a day that does not exist instead of rolling it over", async () => {
    const { parseDueDate } = await import("../src/conventions.ts");
    expect(parseDueDate("2026-02-30")).toBeNull();
    expect(parseDueDate("31/04/2026")).toBeNull();
    expect(parseDueDate("2028-02-29")?.toISOString().slice(0, 10)).toBe("2028-02-29");
  });
});

describe("the words of other tools", () => {
  it("reads Completed, Cancelled, in-progress and In Review without a schema word", () => {
    expect(["Completed", "Canceled", "Cancelled", "Won't fix", "Duplicate"].map((s) => statusKind(s))).toEqual(["done", "done", "done", "done", "done"]);
    expect(["in-progress", "In_Progress", "In Review", "Started"].map((s) => statusKind(s))).toEqual(["inProgress", "inProgress", "inProgress", "inProgress"]);
    expect(statusKind("Completely new")).toBe("todo");
  });
});
