import type { Legame, Oggetto } from "@plancia/core";
import { describe, expect, it } from "vitest";
import { senzaPrefissoId, colonne, dataLeggibile, filtra, iniziali, oggettiDiLavoro, quando, segmentaId, sostituzioni, testoPiano, tonoScadenza } from "@/lib/lavoro";

const o = (chiave: string, tipo: string, stato: string | null, campi: Record<string, unknown> = {}, area: string | null = null): Oggetto => ({
  chiave,
  tipo,
  id: null,
  titolo: chiave,
  stato,
  campi,
  percorso: "x.md",
  riga: 1,
  rigaFine: 1,
  area,
  sezione: null,
});

describe("lavoro", () => {
  const lista = [
    o("task:T1", "task", "in corso", { owner: "Lorenzo + Bruno" }, "business"),
    o("task:T2", "task", "da fare", { owner: "CEO + Claude" }, "business"),
    o("task:T3", "task", "fatta", { owner: "Lorenzo" }),
    o("fase:1", "fase", "bloccata", {}, "prodotto"),
    o("decisione:D1", "decisione", "aperta"),
    o("doc", "nota", null),
  ];

  it("tiene solo gli oggetti con stato, esclusi i tipi indicati", () => {
    expect(oggettiDiLavoro(lista, (t) => t === "decisione").map((x) => x.chiave)).toEqual(["task:T1", "task:T2", "task:T3", "fase:1"]);
  });

  it("filtra per tipo, owner e area", () => {
    const l = oggettiDiLavoro(lista, (t) => t === "decisione");
    expect(filtra(l, { tipo: "task", owner: "lorenzo", area: null }).map((x) => x.chiave)).toEqual(["task:T1", "task:T3"]);
    expect(filtra(l, { tipo: null, owner: null, area: "prodotto" }).map((x) => x.chiave)).toEqual(["fase:1"]);
  });

  it("ordina le colonne per stato e segna quelle chiuse", () => {
    const c = colonne(oggettiDiLavoro(lista, (t) => t === "decisione"));
    expect(c.map((x) => [x.stato, x.chiusa, x.oggetti.length])).toEqual([
      ["da fare", false, 1],
      ["in corso", false, 1],
      ["bloccata", false, 1],
      ["fatta", true, 1],
    ]);
  });
});

it("testo piano, iniziali, scadenze", () => {
  expect(testoPiano("Repo `brain/` e **forte** [qui](a.md)")).toBe("Repo brain/ e forte qui");
  expect(iniziali("Lorenzo")).toBe("Lo");
  expect(iniziali("Clinical lead")).toBe("CL");
  expect(iniziali("CEO")).toBe("Ce");
  expect(iniziali("Claude (bozza)")).toBe("Cl");
  expect([tonoScadenza(-1), tonoScadenza(3), tonoScadenza(30)]).toEqual(["scaduta", "vicina", "normale"]);
  expect([quando(0), quando(1), quando(5), quando(-3)]).toEqual(["oggi", "domani", "tra 5 giorni", "3 giorni fa"]);
});

it("sostituzioni dai legami", () => {
  const l: Legame[] = [{ da: "decisione:D12", a: "decisione:D12@d.md#37", tipo: "sostituisce", percorso: "d.md", riga: 55, risolto: true }];
  const s = sostituzioni(l);
  expect(s.superataDa.get("decisione:D12@d.md#37")).toBe("decisione:D12");
  expect(s.sostituisce.get("decisione:D12")).toEqual(["decisione:D12@d.md#37"]);
});

it("segmenta gli ID noti nel testo", () => {
  expect(segmentaId("vedi D12 e T5.", new Set(["D12", "T5"]))).toEqual([{ testo: "vedi " }, { id: "D12" }, { testo: " e " }, { id: "T5" }, { testo: "." }]);
  expect(segmentaId("D120 no", new Set(["D12"]))).toEqual([{ testo: "D120 no" }]);
});

it("data leggibile", () => {
  expect(dataLeggibile("2026-11-10")).toBe("10 nov 2026");
  expect(dataLeggibile("prima del 2026-11-05")).toBe("prima del 5 nov 2026");
  expect(dataLeggibile(undefined)).toBeNull();
});

it("toglie il prefisso uguale all'ID", () => {
  expect(senzaPrefissoId("D1: il contratto minimo", "D1")).toBe("Il contratto minimo");
  expect(senzaPrefissoId("D10 — Thyme", "D10")).toBe("Thyme");
  expect(senzaPrefissoId("D1 vale", "D1")).toBe("D1 vale");
  expect(senzaPrefissoId("Prezzo", null)).toBe("Prezzo");
});

import { colonne as colonneVista, soddisfa, valoreCampo } from "@/lib/lavoro";
describe("viste dello schema", () => {
  const o = (chiave: string, campi: Record<string, unknown>, stato: string | null = null) =>
    ({ chiave, tipo: "persona", id: null, titolo: chiave, stato, campi, percorso: `${chiave}.md`, riga: 1, rigaFine: 1, area: null, sezione: null });
  const persone = [
    o("a", { ruoli: ["Investitore", "advisor"], stadio: "lista" }),
    o("b", { ruoli: ["fornitore"], stadio: "primo incontro" }),
    o("c", { ruoli: "investitore angel", stadio: "lista" }),
    o("d", { ruoli: ["investitore"] }),
  ];

  it("filtra con ~ (contiene, anche nelle liste) e con =", () => {
    expect(persone.filter((p) => soddisfa(p, "ruoli~investitore")).map((p) => p.chiave)).toEqual(["a", "c", "d"]);
    expect(persone.filter((p) => soddisfa(p, "stadio=Lista")).map((p) => p.chiave)).toEqual(["a", "c"]);
    expect(soddisfa(persone[0]!, undefined)).toBe(true);
    expect(soddisfa(persone[0]!, "scritto male")).toBe(false);
  });

  it("fa le colonne su un campo qualsiasi, nell'ordine del repo, con i senza valore in fondo", () => {
    expect(colonneVista(persone, "stadio").map((c) => [c.stato, c.oggetti.map((x) => x.chiave)])).toEqual([
      ["lista", ["a", "c"]],
      ["primo incontro", ["b"]],
      ["—", ["d"]],
    ]);
    expect(valoreCampo(persone[0]!, "ruoli")).toBe("Investitore");
  });
});
