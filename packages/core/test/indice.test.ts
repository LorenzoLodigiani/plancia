import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { costruisciIndice, leggiSchema, potatura, risolviLink, type Indice } from "../src/index.ts";
import { sorgenteLocale } from "../src/sorgente-locale.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

let ix: Indice;
beforeAll(async () => {
  const schema = leggiSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  ix = await costruisciIndice(sorgenteLocale(DEMO, potatura(schema)), schema);
});

const oggetto = (chiave: string) => ix.oggetti.find((o) => o.chiave === chiave);
const legami = (tipo: string, da?: string) => ix.legami.filter((l) => l.tipo === tipo && (!da || l.da === da));
const diagnosi = (codice: string) => ix.diagnostica.filter((d) => d.codice === codice);

describe("documenti", () => {
  it("indicizza i Markdown dichiarati e salta quelli esclusi", () => {
    const percorsi = ix.documenti.map((d) => d.percorso);
    expect(percorsi).toContain("lavoro/todo.md");
    expect(percorsi).not.toContain("archivio/piano-2025.md");
  });

  it("assegna area e tipo documento", () => {
    const log = ix.documenti.find((d) => d.percorso === "log/2026-11-10.md")!;
    expect(log.tipo).toBe("log");
    expect(ix.documenti.find((d) => d.percorso === "lavoro/todo.md")!.area).toBe("lavoro");
  });
});

describe("formato righe", () => {
  it("legge stato, titolo e campi dal modello", () => {
    expect(oggetto("task:T1")).toMatchObject({
      stato: "in corso",
      titolo: "Comprare il furgone",
      campi: { owner: "Marta", entro: "2026-12-01" },
      riga: 7,
      rigaFine: 9, // le sotto-voci appartengono alla task
    });
    expect(oggetto("task:T2")!.stato).toBe("da fare"); // "[ ]": lo spazio è uno stato
  });

  it("dà una chiave di posizione alle righe senza ID e lo segnala", () => {
    expect(oggetto("fase-prodotto:prodotto/fase-1.md#9")!.titolo).toBe("Pagina dei prezzi, dopo D1");
    expect(diagnosi("oggetto-senza-id")[0]!.messaggio).toBe("fase-prodotto: 7 oggetti su 10 senza ID");
  });

  it("dà a ogni riga la sua sezione: intestazione o paragrafo in grassetto più vicino", () => {
    expect(oggetto("fase-prodotto:1.1")!.sezione).toBe("Attività");
    expect(oggetto("fase-prodotto:2.1")!.sezione).toBe("Furgone");
    expect(oggetto("fase-prodotto:prodotto/fase-2.md#14")).toMatchObject({ titolo: "Calendario dei quartieri, dopo T1", sezione: "Percorsi" });
    expect(oggetto("decisione:D2")!.sezione).toBe("Decisioni prese");
  });

  it("porta le etichette dei tipi e le viste dello schema", () => {
    expect(ix.etichette["fase-prodotto"]).toEqual({ singolare: "Attività prodotto", plurale: "Attività prodotto" });
    expect(ix.etichette["decisione"]).toBeUndefined();
    expect(ix.viste.find((v) => v.tipo === "roadmap")).toMatchObject({ nome: "Roadmap prodotto", di: ["fase-prodotto"] });
  });

  it("annida le righe rientrate sotto la riga che le contiene", () => {
    const figli = legami("contiene", "fase-prodotto:1.2").map((l) => l.a);
    expect(figli).toEqual(["fase-prodotto:prodotto/fase-1.md#7", "fase-prodotto:prodotto/fase-1.md#8"]);
  });
});

describe("formato tabella", () => {
  it("legge solo le sezioni dichiarate, con lo stato della sezione", () => {
    const decisioni = ix.oggetti.filter((o) => o.tipo === "decisione" && o.percorso === "lavoro/decisioni.md");
    expect(decisioni.map((d) => [d.id, d.stato])).toEqual([
      ["D1", "presa"],
      ["D2", "presa"],
      ["D5", "presa"],
      ["D3", "aperta"],
      ["D5", "aperta"],
    ]);
    expect(oggetto("decisione:D2")!.titolo).toBe("Furgone per il ritiro a domicilio, entro dicembre");
  });

  it("trasforma la colonna Sostituisce in un legame, senza contarla anche come citazione", () => {
    expect(legami("sostituisce", "decisione:D2")).toMatchObject([{ a: "decisione:D4", risolto: true }]);
    expect(legami("cita", "decisione:D2").filter((l) => l.a === "decisione:D4")).toHaveLength(0);
  });
});

describe("ID ripetuto nello stesso file", () => {
  it("la riga riaperta è quella corrente e sostituisce quella presa", () => {
    expect(oggetto("decisione:D5")).toMatchObject({ stato: "aperta", riga: 16 });
    expect(oggetto("decisione:D5@lavoro/decisioni.md#9")).toMatchObject({ id: "D5", stato: "presa" });
    expect(legami("sostituisce", "decisione:D5").map((l) => l.a)).toEqual(["decisione:D5@lavoro/decisioni.md#9"]);
  });

  it("le citazioni dell'ID vanno alla riga corrente, senza ambiguità", () => {
    expect(legami("cita", "doc:log/2026-11-10.md").find((l) => l.a.startsWith("decisione:D5"))).toMatchObject({
      a: "decisione:D5",
      risolto: true,
    });
    expect(diagnosi("id-superato").map((d) => d.messaggio)).toEqual(["D5: vale la riga 16, superate le righe 9"]);
    expect(diagnosi("id-ambiguo").map((d) => d.messaggio.split(" ")[0])).toEqual(["D1"]);
  });
});

describe("formato file-per-record", () => {
  it("legge i campi dall'intestazione YAML e usa il file come chiave", () => {
    expect(oggetto("persona:persone/gomme-srl.md")).toMatchObject({
      titolo: "Gomme Srl",
      campi: { ruoli: ["fornitore"], stadio: "primo contatto" },
    });
  });

  it("crea legami campo verso gli oggetti puntati", () => {
    expect(legami("campo", "persona:persone/marta-rossi.md").map((l) => l.a)).toEqual(["task:T1", "task:T3"]);
  });
});

describe("citazioni", () => {
  it("attribuisce la citazione all'oggetto che contiene la riga", () => {
    expect(legami("cita", "task:T3").map((l) => l.a).sort()).toEqual(["decisione:D3", "task:T1"]);
    expect(legami("cita", "doc:lavoro/todo.md").map((l) => l.a)).toEqual(["task:T4"]);
  });

  it("non cita dentro i blocchi di codice né l'oggetto stesso", () => {
    expect(ix.legami.some((l) => l.a.endsWith("T9"))).toBe(false);
    expect(ix.legami.some((l) => l.tipo === "cita" && l.da === l.a)).toBe(false);
  });

  it("non risolve un ID che appartiene a più oggetti, e lo segnala", () => {
    expect(legami("cita").find((l) => l.a === "id:D1")).toMatchObject({ risolto: false });
    expect(diagnosi("id-ambiguo")).toHaveLength(1);
    expect(diagnosi("id-duplicato")).toHaveLength(1);
  });
});

describe("link", () => {
  it("collega i file e segnala solo i link davvero rotti", () => {
    expect(legami("link", "doc:README.md").map((l) => l.a)).toEqual(["doc:lavoro/todo.md", "doc:lavoro/decisioni.md"]);
    expect(diagnosi("link-rotto").map((d) => d.messaggio)).toEqual(["lavoro/listino.md non esiste"]);
  });

  it("risolve percorsi relativi e assoluti, ignora esterni e ancore", () => {
    expect(risolviLink("a/b.md", "../c.md#sez")).toBe("c.md");
    expect(risolviLink("a/b.md", "/docs/x%20y.md")).toBe("docs/x y.md");
    expect(risolviLink("a/b.md", "https://esempio.it")).toBeNull();
    expect(risolviLink("a/b.md", "#ancora")).toBeNull();
    expect(risolviLink("b.md", "../fuori.md")).toBeNull();
  });
});

describe("registri", () => {
  it("dà l'ID dal titolo, ma non a due righe con lo stesso titolo nello stesso file", () => {
    expect(oggetto("contatto:paolo-neri")).toMatchObject({ id: "paolo-neri", titolo: "Paolo Neri", campi: { categoria: "cliente" } });
    const daTrovare = ix.oggetti.filter((o) => o.tipo === "contatto" && o.titolo === "Da trovare");
    expect(daTrovare.map((o) => [o.id, o.chiave])).toEqual([
      [null, "contatto:contatti/persone.md#8"],
      [null, "contatto:contatti/persone.md#9"],
    ]);
  });

  it("legge solo le tabelle dichiarate e lo stato dalla colonna indicata", () => {
    expect(ix.oggetti.filter((o) => o.tipo === "cliente").map((o) => [o.chiave, o.stato])).toEqual([
      ["cliente:bar-centrale", "preventivo"],
      ["cliente:scuola-media-verdi", "contatto"],
    ]);
  });

  it("unisce le righe dello stesso oggetto in file diversi: la prima fonte vale, ogni riga tiene i suoi campi", () => {
    const g = oggetto("contatto:giulia-bianchi-pedali-veloci")!;
    expect(g).toMatchObject({ percorso: "contatti/persone.md", stato: "contatto", campi: { categoria: "partner", prossimo_passo: "Presentata da Paolo Neri" } });
    expect(g.campi["tipo"]).toBeUndefined();
    expect(g.altrove).toEqual([expect.objectContaining({ percorso: "contatti/sponsor.md", riga: 5, campi: expect.objectContaining({ tipo: "sponsor" }) })]);
    expect(ix.oggetti.filter((o) => o.titolo.startsWith("Giulia"))).toHaveLength(1);
    expect(diagnosi("registro-unito")).toHaveLength(1);
    expect(legami("contiene").some((l) => l.da === "doc:contatti/sponsor.md" && l.a === g.chiave)).toBe(true);
    // Le citazioni nella riga dell'altro file partono dall'oggetto unito.
    expect(legami("cita", g.chiave).map((l) => l.a)).toContain("task:T3");
  });

  it("riconosce i nomi nel testo, anche senza la parentesi, e collega i registri tra loro", () => {
    const da = (a: string) => legami("cita").filter((l) => l.a === a).map((l) => l.da);
    expect(da("contatto:paolo-neri")).toEqual(expect.arrayContaining(["cliente:bar-centrale", "contatto:giulia-bianchi-pedali-veloci", "doc:log/2026-11-10.md"]));
    expect(da("cliente:bar-centrale")).toEqual(expect.arrayContaining(["contatto:paolo-neri", "doc:log/2026-11-10.md"]));
    // La tabella "Note dalle visite" non è un registro, ma il nome citato lì porta al cliente.
    expect(legami("cita").some((l) => l.a === "cliente:bar-centrale" && l.riga === 23)).toBe(true);
    expect(legami("cita").every((l) => l.da !== l.a)).toBe(true);
  });

  it("porta le viste registro con campi e filtri", () => {
    expect(ix.viste.filter((v) => v.tipo === "registro")).toEqual([
      expect.objectContaining({ nome: "Contatti", di: ["contatto"], filtri: ["categoria", "stadio"] }),
      expect.objectContaining({ nome: "Clienti", di: ["cliente"], campi: ["settore", "referente", "via", "prossimo_passo"] }),
    ]);
  });
});
