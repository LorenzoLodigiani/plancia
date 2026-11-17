import type { Sintesi, VoceSintesi } from "@plancia/core";
import { describe, expect, it } from "vitest";
import type { Indicizzazione } from "@/lib/dati";
import { categorie, daGuardare, fermo, perCategoria, rigaProgetto, SENZA_CATEGORIA, totali, type Progetto } from "@/lib/panoramica";

const OGGI = new Date("2026-11-17T10:00:00Z");
const conto = (fatta: number, daFare: number, bloccata = 0, inCorso = 0) => ({ fatta, daFare, bloccata, inCorso, totale: fatta + daFare + bloccata + inCorso });
const voce = (chiave: string, entro: string | null = null): VoceSintesi => ({ chiave, tipo: "task", id: null, titolo: chiave, stato: "da fare", owner: null, entro });

function progetto(id: string, nome: string, categoria: string | null, sintesi: Sintesi | null, commit: string[] = []): Progetto {
  const ultima = {
    ricevuta_il: OGGI.toISOString(), commit_sha: null, durata_ms: null, documenti: 0, oggetti: 0, legami: 0,
    diagnostica: [], viste: [], etichette: {}, categoria, ruoli: {}, sintesi,
  } satisfies Indicizzazione;
  return { ws: { id, nome, repo: `o/${id}`, branch: "main" }, ultima, commit: commit.map((data, i) => ({ sha: `${id}${i}`, autore: "A", data, messaggio: "m", file: [] })) };
}

const officina = progetto("a", "Officina", "business", {
  stati: [
    { tipo: "task", ruolo: "task", conteggio: conto(2, 1, 1) },
    { tipo: "lavoretto", ruolo: "task", conteggio: conto(1, 1) },
    { tipo: "fase", ruolo: null, conteggio: conto(3, 1) },
  ],
  decisioniAperte: 2,
  blocchi: [voce("task:T3", "2026-11-10")],
  scadenze: [voce("task:T3", "2026-11-10"), voce("task:T1", "2026-11-15"), voce("task:T2", "2026-11-20"), voce("task:T9", "2027-02-01")],
}, ["2026-11-16T09:00:00Z", "2026-11-01T09:00:00Z"]);
const orto = progetto("b", "Orto", "personale", { stati: [], decisioniAperte: 0, blocchi: [], scadenze: [voce("task:O1", "2026-11-18")] });
const vecchio = progetto("c", "Archivio", null, null);

describe("rigaProgetto", () => {
  it("somma i tipi con ruolo task e tiene gli altri a parte", () => {
    const r = rigaProgetto(officina, OGGI);
    expect(r.task).toEqual(conto(3, 2, 1));
    expect(r.altri).toEqual([{ tipo: "fase", conteggio: conto(3, 1) }]);
  });

  it("conta scadute e in scadenza entro 14 giorni, blocchi, decisioni e commit della settimana", () => {
    expect(rigaProgetto(officina, OGGI)).toMatchObject({ scadute: 2, imminenti: 1, blocchi: 1, decisioni: 2, commitSettimana: 1, categoria: "business" });
  });

  it("riconosce un indice senza sintesi e un progetto fermo", () => {
    const r = rigaProgetto(vecchio, OGGI);
    expect(r).toMatchObject({ senzaSintesi: true, indicizzato: true, task: conto(0, 0) });
    expect(fermo(r, OGGI)).toBe(true);
    expect(fermo(rigaProgetto(officina, OGGI), OGGI)).toBe(false);
  });
});

describe("categorie", () => {
  it("in ordine alfabetico, senza categoria in fondo; dentro per nome", () => {
    const righe = [vecchio, orto, officina].map((p) => rigaProgetto(p, OGGI));
    expect(categorie(righe)).toEqual(["business", "personale", SENZA_CATEGORIA]);
    expect(perCategoria(righe).map(([c, r]) => [c, r.map((x) => x.ws.nome)])).toEqual([
      ["business", ["Officina"]],
      ["personale", ["Orto"]],
      [SENZA_CATEGORIA, ["Archivio"]],
    ]);
  });
});

describe("daGuardare", () => {
  it("prima i blocchi, poi le scadenze entro 14 giorni dalla più vicina, senza doppioni", () => {
    const v = daGuardare([orto, officina], OGGI);
    expect(v.map((x) => [x.ws.id, x.voce.chiave, x.bloccata, x.giorni])).toEqual([
      ["a", "task:T3", true, -7],
      ["a", "task:T1", false, -2],
      ["b", "task:O1", false, 1],
      ["a", "task:T2", false, 3],
    ]);
  });
});

describe("totali", () => {
  it("somma tutti i progetti", () => {
    const t = totali([officina, orto, vecchio].map((p) => rigaProgetto(p, OGGI)), OGGI);
    expect(t).toMatchObject({ blocchi: 1, scadute: 2, imminenti: 2, decisioni: 2, fermi: 2 });
    expect(t.task.totale).toBe(6);
  });
});
