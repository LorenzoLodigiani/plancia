import type { Legame, Oggetto } from "@plancia/core";
import { describe, expect, it } from "vitest";
import type { DocumentoBreve } from "@/lib/dati";
import { conteggi, costruisciGrafo, filtraGrafo, piuCollegati, SENZA_AREA, type Filtri } from "@/lib/grafo";

const doc = (percorso: string, area: string | null): DocumentoBreve => ({
  chiave: `doc:${percorso}`,
  percorso,
  area,
  tipo: null,
  titolo: percorso,
  intestazioni: [],
  token: 1,
  byte: 1,
});
const ogg = (chiave: string, tipo: string, id: string, percorso: string, area: string | null): Oggetto => ({
  chiave,
  tipo,
  id,
  titolo: id,
  stato: null,
  campi: {},
  percorso,
  riga: 1,
  rigaFine: 1,
  area,
  sezione: null,
});
const leg = (da: string, a: string, tipo: Legame["tipo"], riga = 1): Legame => ({ da, a, tipo, percorso: "x.md", riga, risolto: !a.startsWith("id:") });

const documenti = [doc("a.md", "lavoro"), doc("b.md", null)];
const oggetti = [ogg("task:T1", "task", "T1", "a.md", "lavoro"), ogg("decisione:D1", "decisione", "D1", "a.md", "lavoro")];
const legami = [
  leg("doc:b.md", "decisione:D1", "cita", 1),
  leg("doc:b.md", "decisione:D1", "cita", 4),
  leg("task:T1", "decisione:D1", "cita"),
  leg("doc:a.md", "task:T1", "contiene"),
  leg("doc:a.md", "decisione:D1", "contiene"),
  leg("doc:b.md", "doc:a.md", "link"),
  leg("doc:b.md", "id:B9", "cita"),
  leg("task:T1", "task:T1", "cita"),
];

const tutti = (): Filtri => ({
  tipi: new Set(["documento", "task", "decisione", "id"]),
  aree: null,
  legami: new Set(["cita", "link", "campo", "sostituisce"]),
  nascondiIsolati: false,
});

describe("costruisciGrafo", () => {
  const g = costruisciGrafo(documenti, oggetti, legami);

  it("riunisce le occorrenze dello stesso legame e salta gli anelli", () => {
    const d1 = g.archi.find((a) => a.da === "doc:b.md" && a.a === "decisione:D1")!;
    expect(d1.peso).toBe(2);
    expect(g.archi.some((a) => a.da === a.a)).toBe(false);
    expect(g.archi).toHaveLength(6);
  });

  it("aggiunge un nodo per ogni ID non risolto", () => {
    expect(g.nodi.find((n) => n.chiave === "id:B9")).toMatchObject({ tipo: "id", titolo: "B9", area: null });
  });

  it("calcola il grado senza contare contiene", () => {
    const grado = Object.fromEntries(g.nodi.map((n) => [n.chiave, n.grado]));
    expect(grado).toMatchObject({ "decisione:D1": 2, "task:T1": 1, "doc:a.md": 1, "doc:b.md": 3, "id:B9": 1 });
  });
});

describe("filtraGrafo", () => {
  const g = costruisciGrafo(documenti, oggetti, legami);

  it("tiene solo gli archi fra nodi visibili e ricalcola il grado", () => {
    const f = tutti();
    f.tipi.delete("documento");
    const v = filtraGrafo(g, f);
    expect(v.nodi.map((n) => n.chiave).sort()).toEqual(["decisione:D1", "id:B9", "task:T1"]);
    expect(v.archi).toEqual([expect.objectContaining({ da: "task:T1", a: "decisione:D1" })]);
    expect(v.nodi.find((n) => n.chiave === "id:B9")!.grado).toBe(0);
  });

  it("nasconde gli isolati se richiesto", () => {
    const f = { ...tutti(), nascondiIsolati: true };
    f.tipi.delete("documento");
    expect(filtraGrafo(g, f).nodi.map((n) => n.chiave).sort()).toEqual(["decisione:D1", "task:T1"]);
  });

  it("filtra per area, tenendo gli ID non risolti e i nodi senza area se scelti", () => {
    const soloLavoro = filtraGrafo(g, { ...tutti(), aree: new Set(["lavoro"]) });
    expect(soloLavoro.nodi.map((n) => n.chiave).sort()).toEqual(["decisione:D1", "doc:a.md", "id:B9", "task:T1"]);
    const senza = filtraGrafo(g, { ...tutti(), aree: new Set([SENZA_AREA]) });
    expect(senza.nodi.map((n) => n.chiave).sort()).toEqual(["doc:b.md", "id:B9"]);
  });

  it("mostra contiene solo se attivato", () => {
    const f = tutti();
    expect(filtraGrafo(g, f).archi.some((a) => a.tipo === "contiene")).toBe(false);
    f.legami.add("contiene");
    expect(filtraGrafo(g, f).archi.filter((a) => a.tipo === "contiene")).toHaveLength(2);
  });
});

it("conteggi e nodi più collegati", () => {
  const g = costruisciGrafo(documenti, oggetti, legami);
  expect(conteggi(g.nodi, (n) => n.tipo)).toEqual([
    ["documento", 2],
    ["decisione", 1],
    ["id", 1],
    ["task", 1],
  ]);
  expect([...piuCollegati(g.nodi, 2)]).toEqual(["doc:b.md", "decisione:D1"]);
});
