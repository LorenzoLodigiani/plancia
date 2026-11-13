import type { Legame } from "@plancia/core";
import { describe, expect, it } from "vitest";
import { contaCitazioni, dataScadenza, estratto, giorniA, nodiPerChiave, nomina, persone, raggio } from "@/lib/vista";

describe("dataScadenza", () => {
  it("legge date ISO, italiane e mesi", () => {
    expect(dataScadenza("2026-11-26 (proposta)")?.toISOString().slice(0, 10)).toBe("2026-11-26");
    expect(dataScadenza("entro il 3/12/2026")?.toISOString().slice(0, 10)).toBe("2026-12-03");
    expect(dataScadenza("gennaio 2027, da anticipare")?.toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(dataScadenza("prima della prima conversazione HR")).toBeNull();
    expect(dataScadenza(undefined)).toBeNull();
  });

  it("conta i giorni da oggi", () => {
    expect(giorniA(new Date(Date.UTC(2026, 10, 20)), new Date(Date.UTC(2026, 10, 13, 18)))).toBe(7);
    expect(giorniA(new Date(Date.UTC(2026, 10, 12)), new Date(Date.UTC(2026, 10, 13)))).toBe(-1);
  });
});

describe("owner", () => {
  it("riconosce una persona per nome di battesimo", () => {
    expect(nomina("Lorenzo + Bruno", "Lorenzo Lodigiani")).toBe(true);
    expect(nomina("CEO + Claude", "Lorenzo Lodigiani")).toBe(false);
    expect(nomina("Lorenza", "Lorenzo")).toBe(false);
  });
  it("separa le persone", () => {
    expect(persone("Lorenzo + Bruno")).toEqual(["Lorenzo", "Bruno"]);
    expect(persone("CEO, COO / Claude")).toEqual(["CEO", "COO", "Claude"]);
  });
});

describe("raggio", () => {
  const legami: Legame[] = [
    { da: "doc:a.md", a: "decisione:D1", tipo: "cita", percorso: "a.md", riga: 1, risolto: true },
    { da: "doc:a.md", a: "decisione:D1", tipo: "cita", percorso: "a.md", riga: 5, risolto: true },
    { da: "task:T1", a: "decisione:D1", tipo: "cita", percorso: "t.md", riga: 2, risolto: true },
    { da: "doc:t.md", a: "task:T1", tipo: "contiene", percorso: "t.md", riga: 2, risolto: true },
  ];
  const nodi = nodiPerChiave(
    [{ chiave: "doc:a.md", percorso: "a.md", area: null, tipo: null, titolo: "A", intestazioni: [], token: 1, byte: 1 }],
    [{ chiave: "task:T1", tipo: "task", id: "T1", titolo: "Uno", stato: "da fare", campi: {}, percorso: "t.md", riga: 2, rigaFine: 2, area: null, sezione: null }],
  );

  it("raggruppa chi cita per tipo e conta le occorrenze", () => {
    const g = raggio("decisione:D1", legami, nodi);
    expect(g.map((x) => [x.tipo, x.voci.map((v) => [v.nodo.chiave, v.legami.length])])).toEqual([
      ["documento", [["doc:a.md", 2]]],
      ["task", [["task:T1", 1]]],
    ]);
  });

  it("conta le sorgenti distinte, senza contiene", () => {
    expect(contaCitazioni(legami).get("decisione:D1")).toBe(2);
    expect(contaCitazioni(legami).has("task:T1")).toBe(false);
  });
});

it("estratto attorno alla parola cercata", () => {
  expect(estratto("uno due tre quattro cinque", "tre", 4)).toBe("…due tre qua…");
  expect(estratto("niente", "x")).toBeNull();
});

import { testoSemplice } from "@/lib/vista";
it("toglie la sintassi Markdown dai titoli", () => {
  expect(testoSemplice("**FNA ex gravissimi (B1)** (2/11): vedi `misure-fna.md` e [qui](a.md)")).toBe("FNA ex gravissimi (B1) (2/11): vedi misure-fna.md e qui");
  expect(testoSemplice("Costo 2*3 e *corsivo* _ok_")).toBe("Costo 2*3 e corsivo _ok_");
});

import { inizioDiIeri } from "@/lib/vista";
it("la mezzanotte di ieri a Roma, con l'ora legale o senza", () => {
  // 13 novembre 2026 ore 19:00 a Roma (UTC+1) → 12 novembre 00:00 Roma = 11 nov 23:00 UTC
  expect(inizioDiIeri(new Date("2026-11-13T18:00:00Z")).toISOString()).toBe("2026-11-11T23:00:00.000Z");
  // 2 luglio 2026 ore 01:30 a Roma (UTC+2) → 1 luglio 00:00 Roma = 30 giugno 22:00 UTC
  expect(inizioDiIeri(new Date("2026-07-01T23:30:00Z")).toISOString()).toBe("2026-06-30T22:00:00.000Z");
});
