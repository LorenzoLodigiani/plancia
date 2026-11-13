import type { Commit, Oggetto } from "@plancia/core";
import { describe, expect, it } from "vitest";
import type { DocumentoBreve } from "@/lib/dati";
import { attivitaPerGiorno, caricoPerOwner, colonneScadenze, contaStati, FUORI_INDICE, SENZA_OWNER } from "@/lib/oggi";

const ogg = (chiave: string, stato: string | null, campi: Record<string, unknown> = {}): Oggetto =>
  ({ chiave, tipo: "task", id: null, titolo: chiave, stato, campi, percorso: "t.md", riga: 1, rigaFine: 1, area: null }) as Oggetto;
const doc = (percorso: string, area: string | null): DocumentoBreve => ({ chiave: `doc:${percorso}`, percorso, area, tipo: null, titolo: percorso, intestazioni: [], token: 1, byte: 1 });
const com = (data: string, file: string[]): Commit => ({ sha: data + file.join(), autore: "A", data, messaggio: "m", file });

describe("contaStati", () => {
  it("riduce gli stati dello schema a quattro categorie", () => {
    const c = contaStati([ogg("a", "fatta"), ogg("b", "in corso"), ogg("c", "bloccata"), ogg("d", "da fare"), ogg("e", "aperta"), ogg("f", null)]);
    expect(c).toEqual({ fatta: 1, inCorso: 1, bloccata: 1, daFare: 3, totale: 6 });
  });
});

describe("attivitaPerGiorno", () => {
  const documenti = [doc("lavoro/a.md", "lavoro"), doc("lavoro/b.md", "lavoro"), doc("prodotto/c.md", "prodotto")];
  const adesso = new Date("2026-11-13T10:00:00Z");

  it("mette ogni commit nel suo giorno locale e nell'area prevalente", () => {
    const { giorni, aree } = attivitaPerGiorno(
      [
        com("2026-11-13T08:00:00Z", ["lavoro/a.md", "lavoro/b.md", "prodotto/c.md"]),
        com("2026-11-12T23:30:00Z", ["prodotto/c.md"]), // già il 13 a Roma
        com("2026-11-11T09:00:00Z", ["README.md"]),
        com("2026-10-01T09:00:00Z", ["lavoro/a.md"]), // fuori finestra
      ],
      documenti,
      3,
      adesso,
    );
    expect(giorni.map((g) => g.giorno)).toEqual(["2026-11-11", "2026-11-12", "2026-11-13"]);
    expect(giorni[2]).toMatchObject({ totale: 2, perArea: { lavoro: 1, prodotto: 1 } });
    expect(giorni[1]!.totale).toBe(0);
    expect(giorni[0]!.perArea).toEqual({ [FUORI_INDICE]: 1 });
    expect(aree).toEqual(["lavoro", "prodotto", FUORI_INDICE]);
  });

  it("dopo mezzanotte a Roma il giorno è già quello nuovo", () => {
    const { giorni } = attivitaPerGiorno([], documenti, 2, new Date("2026-11-13T23:30:00Z"));
    expect(giorni.map((g) => g.giorno)).toEqual(["2026-11-13", "2026-11-14"]);
  });
});

describe("caricoPerOwner", () => {
  it("conta una task per ogni persona citata, senza owner in fondo", () => {
    const carico = caricoPerOwner([
      ogg("a", "in corso", { owner: "Anna + Bruno" }),
      ogg("b", "da fare", { owner: "Bruno" }),
      ogg("c", "bloccata"),
    ]);
    expect(carico.map((c) => [c.persona, c.conteggio.totale])).toEqual([["Bruno", 2], ["Anna", 1], [SENZA_OWNER, 1]]);
    expect(carico[0]!.conteggio).toMatchObject({ inCorso: 1, daFare: 1 });
  });
});

describe("colonneScadenze", () => {
  it("separa le scadute e mette le altre nel loro giorno, prima quelle in corso", () => {
    const voci = [
      { oggetto: ogg("a", "da fare"), giorni: 2 },
      { oggetto: ogg("b", "in corso"), giorni: 2 },
      { oggetto: ogg("c", "da fare"), giorni: -3 },
      { oggetto: ogg("d", "da fare"), giorni: 20 },
      { oggetto: ogg("e", "da fare"), giorni: null },
    ];
    const { scadute, perGiorno } = colonneScadenze(voci, 14);
    expect(scadute.map((v) => v.oggetto.chiave)).toEqual(["c"]);
    expect(perGiorno).toHaveLength(15);
    expect(perGiorno[2]!.map((v) => v.oggetto.chiave)).toEqual(["b", "a"]);
    expect(perGiorno.flat()).toHaveLength(2);
  });
});
