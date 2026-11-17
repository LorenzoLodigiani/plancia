import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { costruisciIndice, dataScadenza, leggiSchema, potatura, ruoloDi, sintesi, type Indice, type Oggetto } from "../src/index.ts";
import { sorgenteLocale } from "../src/sorgente-locale.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

let ix: Indice;
beforeAll(async () => {
  const schema = leggiSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  ix = await costruisciIndice(sorgenteLocale(DEMO, potatura(schema)), schema);
});

describe("categoria e ruoli nell'indice", () => {
  it("porta la categoria dello schema", () => {
    expect(ix.categoria).toBe("business");
  });

  it("dà a ogni tipo il ruolo dichiarato o quello del nome", () => {
    expect(ix.ruoli).toEqual({ task: "task", imprevisto: "bloccante", decisione: "decisione" });
  });

  it("senza ruoli nell'indice (indici vecchi) il ruolo viene dal nome", () => {
    expect(ruoloDi("task")).toBe("task");
    expect(ruoloDi("imprevisto")).toBeNull();
    expect(ruoloDi("imprevisto", { imprevisto: "bloccante" })).toBe("bloccante");
  });
});

describe("sintesi del demo", () => {
  it("conta gli stati per tipo, le task per prime e senza i registri", () => {
    const s = ix.sintesi!;
    expect(s.stati[0]).toMatchObject({ tipo: "task", ruolo: "task", conteggio: { totale: 4, fatta: 1, inCorso: 1, bloccata: 1, daFare: 1 } });
    const tipi = s.stati.map((x) => x.tipo);
    expect(tipi).toContain("fase-prodotto");
    expect(tipi).not.toContain("contatto");
    expect(tipi).not.toContain("cliente");
  });

  it("i blocchi sono le task bloccate e i bloccanti aperti, anche con un altro nome", () => {
    expect(ix.sintesi!.blocchi.map((b) => b.chiave)).toEqual(expect.arrayContaining(["task:T3", "imprevisto:I1"]));
    expect(ix.sintesi!.blocchi.map((b) => b.chiave)).not.toContain("imprevisto:I2");
  });

  it("le scadenze sono le task aperte con una data, dalla più vicina", () => {
    expect(ix.sintesi!.scadenze.map((v) => [v.chiave, v.entro])).toEqual([
      ["task:T1", "2026-12-01"],
      ["task:T3", "2027-03-01"],
    ]);
    expect(ix.sintesi!.scadenze[0]!.owner).toBe("Marta");
  });

  it("conta le decisioni aperte", () => {
    expect(ix.sintesi!.decisioniAperte).toBe(ix.oggetti.filter((o) => o.tipo === "decisione" && o.stato === "aperta").length);
  });
});

describe("sintesi", () => {
  const o = (chiave: string, tipo: string, stato: string | null, campi: Record<string, unknown> = {}): Oggetto => ({
    chiave, tipo, id: null, titolo: chiave, stato, campi, percorso: "x.md", riga: 1, rigaFine: 1, area: null, sezione: null,
  });

  it("senza elenco dei tipi conta tutti quelli con uno stato", () => {
    const s = sintesi([o("a", "fase", "fatta"), o("b", "nota", null)], {});
    expect(s.stati.map((x) => x.tipo)).toEqual(["fase"]);
  });

  it("una scadenza senza data non entra", () => {
    const s = sintesi([o("a", "task", "da fare", { entro: "prima dell'estate" }), o("b", "task", "da fare", { entro: "26/11/2026" })], { task: "task" });
    expect(s.scadenze.map((v) => v.entro)).toEqual(["2026-11-26"]);
  });
});

describe("dataScadenza", () => {
  it("legge ISO, giorno/mese/anno e il mese per esteso (fine mese)", () => {
    expect(dataScadenza("2026-11-26 (proposta)")?.toISOString().slice(0, 10)).toBe("2026-11-26");
    expect(dataScadenza("gennaio 2027")?.toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(dataScadenza(3)).toBeNull();
  });
});
