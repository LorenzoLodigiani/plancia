import { describe, expect, it } from "vitest";
import { returnPath } from "@/lib/paths";

describe("returnPath", () => {
  it("keeps a path of this site, with its query and hash", () => {
    expect(returnPath("/w/acme/work?type=task#T3")).toBe("/w/acme/work?type=task#T3");
    expect(returnPath("/")).toBe("/");
  });

  it("never leads to another site", () => {
    for (const from of ["//evil.example", "/\\evil.example", "/\\/evil.example", "https://evil.example", "evil.example", "/\tevil", "javascript:alert(1)", ""]) {
      expect(returnPath(from), from).toBe("/");
    }
  });
});
