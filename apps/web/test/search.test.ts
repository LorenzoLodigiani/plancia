import { describe, expect, it } from "vitest";
import { ilikeAny } from "@/lib/search";

describe("ilikeAny", () => {
  it("quotes the value, so commas and parentheses are text", () => {
    expect(ilikeAny(["content", "title"], "Rossi, Mario")).toBe('content.ilike."%Rossi, Mario%",title.ilike."%Rossi, Mario%"');
    expect(ilikeAny(["title"], "f(x)")).toBe('title.ilike."%f(x)%"');
  });

  it("escapes LIKE's wildcards, quotes and backslashes; a star is one character, not everything", () => {
    expect(ilikeAny(["title"], "50%_off")).toBe('title.ilike."%50\\\\%\\\\_off%"');
    expect(ilikeAny(["title"], 'say "hi"')).toBe('title.ilike."%say \\"hi\\"%"');
    expect(ilikeAny(["title"], "a\\b")).toBe('title.ilike."%a\\\\\\\\b%"');
    expect(ilikeAny(["title"], "*")).toBe('title.ilike."%_%"');
  });
});
