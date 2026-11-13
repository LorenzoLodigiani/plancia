import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { costruisciIndice, leggiSchema, potatura, type Indice } from "@plancia/core";
import { sorgenteLocale } from "@plancia/core/locale";
import { beforeAll, describe, expect, it } from "vitest";
import { contaStati } from "@/lib/oggi";
import { categoriaFase, faseIniziale, fasiDellaRoadmap, nomeFase } from "@/lib/roadmap";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
let indice: Indice;
beforeAll(async () => {
  const schema = leggiSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  indice = await costruisciIndice(sorgenteLocale(DEMO, potatura(schema)), schema);
});

const fasi = () => {
  const vista = indice.viste.find((v) => v.tipo === "roadmap")!;
  return fasiDellaRoadmap(vista, indice.oggetti, indice.documenti, indice.legami);
};

describe("roadmap", () => {
  it("separa sigla e nome della fase, senza lo stato in coda", () => {
    expect(nomeFase("Fase 2 · Territorio + modulistica — 🟡")).toEqual({ sigla: "Fase 2", nome: "Territorio + modulistica" });
    expect(nomeFase("Lancio")).toEqual({ sigla: null, nome: "Lancio" });
  });

  it("fa una fase per file, con i gruppi del file e le sotto-voci sotto la loro voce", () => {
    const [uno, due] = fasi();
    expect(uno!.percorso).toBe("prodotto/fase-1.md");
    expect(uno!.gruppi.map((g) => g.sezione)).toEqual(["Attività"]);
    const voce12 = uno!.gruppi[0]!.voci.find((v) => v.oggetto.id === "1.2")!;
    expect(voce12.figli.map((f) => [f.oggetto.titolo, f.livello])).toEqual([["Calendario condiviso", 1], ["Modulo di contatto", 1]]);
    expect(uno!.gruppi[0]!.voci).toHaveLength(4); // le sotto-voci non sono voci a sé
    expect(due!.gruppi.map((g) => [g.sezione, g.voci.length])).toEqual([["Furgone", 2], ["Percorsi", 2]]);
    expect(due!.categoria).toBe("daFare");
  });

  it("conta i collegamenti di ogni voce", () => {
    const voce = fasi()[1]!.gruppi[1]!.voci[0]!; // "Calendario dei quartieri, dopo T1"
    expect(voce.collegamenti).toBeGreaterThanOrEqual(1);
  });

  it("apre la prima fase in corso", () => {
    expect(faseIniziale(fasi())!.percorso).toBe("prodotto/fase-1.md");
    const c = contaStati([]);
    expect(categoriaFase({ ...c, fatta: 2, totale: 2 })).toBe("fatta");
    expect(categoriaFase({ ...c, bloccata: 1, daFare: 1, totale: 2 })).toBe("bloccata");
  });
});
