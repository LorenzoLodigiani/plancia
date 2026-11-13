import { describe, expect, it } from "vitest";
import { compatto, formattaToken, percorsoDaSegmenti, riscriviLink, senzaIntestazioneYaml, valoreCampo, vociIndice } from "@/lib/documenti";

describe("token", () => {
  it("formatta in modo compatto", () => {
    expect(formattaToken(820)).toBe("820 token");
    expect(formattaToken(4210)).toBe("4,2k token");
    expect(formattaToken(17400)).toBe("17k token");
    expect(compatto(177442)).toBe("177k");
  });
});

describe("riscriviLink", () => {
  const indicizzati = new Set(["business/decisioni.md", "docs/roadmap.md", "business/team/README.md"]);
  it("porta ai documenti indicizzati, con l'ancora", () => {
    expect(riscriviLink("w1", "business/todo.md", "decisioni.md#decisioni-aperte", indicizzati)).toEqual({
      tipo: "interno",
      href: "/w/w1/documenti/business/decisioni.md#decisioni-aperte",
    });
    expect(riscriviLink("w1", "business/todo.md", "../docs/roadmap.md", indicizzati)).toMatchObject({ tipo: "interno" });
    expect(riscriviLink("w1", "business/todo.md", "team/", indicizzati)).toEqual({ tipo: "interno", href: "/w/w1/documenti/business/team/README.md" });
  });
  it("distingue ancore, link esterni e file non indicizzati", () => {
    expect(riscriviLink("w1", "a.md", "#sez", indicizzati)).toEqual({ tipo: "ancora", href: "#sez" });
    expect(riscriviLink("w1", "a.md", "https://esempio.it", indicizzati)).toMatchObject({ tipo: "esterno" });
    expect(riscriviLink("w1", "business/todo.md", "../reviewer/README.md", indicizzati)).toEqual({ tipo: "non-indicizzato", destinazione: "reviewer/README.md" });
  });
});

describe("indice delle intestazioni", () => {
  it("calcola le ancore come rehype-slug, duplicati compresi", () => {
    const voci = vociIndice([
      { livello: 1, testo: "Titolo" },
      { livello: 2, testo: "Decisioni aperte" },
      { livello: 3, testo: "Note" },
      { livello: 2, testo: "Note" },
      { livello: 4, testo: "Dettaglio" },
    ]);
    expect(voci.map((v) => v.slug)).toEqual(["decisioni-aperte", "note", "note-1"]);
  });
});

describe("varie", () => {
  it("toglie l'intestazione YAML", () => {
    expect(senzaIntestazioneYaml("---\nnome: X\n---\n\n# T\n")).toBe("\n# T\n");
    expect(senzaIntestazioneYaml("# T\n")).toBe("# T\n");
  });
  it("decodifica i segmenti", () => {
    expect(percorsoDaSegmenti(["business", "note%20varie.md"])).toBe("business/note varie.md");
  });
  it("scrive i valori dei campi", () => {
    expect(valoreCampo(["a", "b"])).toBe("a, b");
    expect(valoreCampo(null)).toBe("—");
  });
});
