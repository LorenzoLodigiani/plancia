import { describe, expect, it } from "vitest";
import { diagnostic, diagnosticText, pickLang } from "../src/messages.ts";

describe("pickLang", () => {
  it("takes the first language Plancia speaks, by preference", () => {
    expect(pickLang("it-IT,it;q=0.9,en;q=0.8")).toBe("it");
    expect(pickLang("de-DE,de;q=0.9,it;q=0.8,en;q=0.5")).toBe("it");
    expect(pickLang("fr-FR")).toBe("en");
    expect(pickLang("en;q=0.3,it;q=0.7")).toBe("it");
  });
  it("lets an explicit choice win over the header, and skips empty ones", () => {
    expect(pickLang("en", "it-IT")).toBe("en");
    expect(pickLang(undefined, "", "it_IT.UTF-8")).toBe("it");
    expect(pickLang("C.UTF-8")).toBe("en");
  });
});

describe("diagnostics", () => {
  it("store the English text and say it again in Italian from the params", () => {
    const d = diagnostic({ level: "info", code: "unresolved-citation", params: { id: "D9", count: 3, files: 2 }, path: "a.md", line: 4 });
    expect(d.message).toBe("D9 is cited 3 times in 2 files but matches no item");
    expect(diagnosticText(d, "it")).toBe("D9 è citato 3 volte in 2 file ma non corrisponde a nessun elemento");
    expect(diagnosticText(d, "en")).toBe(d.message);
  });
  it("keep the English text of an index written before the params", () => {
    expect(diagnosticText({ code: "broken-link", message: "x.md does not exist" }, "it")).toBe("x.md does not exist");
  });
});
