import { describe, expect, it } from "vitest";
import { ErroreSchema, leggiMarkdown, leggiSchema } from "../src/index.ts";

describe("leggiSchema", () => {
  it("applica i default", () => {
    const s = leggiSchema("progetto: Prova\n");
    expect(s.indicizza).toEqual(["**/*.md"]);
    expect(s.tipi).toEqual({});
  });

  it("accetta un glob singolo come stringa", () => {
    const s = leggiSchema("progetto: P\ntipi:\n  nota: { fonte: note/*.md, formato: file-per-record }\n");
    expect(s.tipi["nota"]!.fonte).toEqual(["note/*.md"]);
  });

  it("rifiuta formati sconosciuti, chiavi sbagliate e regex non valide, dicendo dove", () => {
    const errore = (yaml: string) => {
      try {
        leggiSchema(yaml);
      } catch (e) {
        return (e as ErroreSchema).problemi.join("\n");
      }
      throw new Error("doveva fallire");
    };
    expect(errore("progetto: P\ntipi:\n  x: { fonte: a.md, formato: foglio }\n")).toMatch(/tipi\.x\.formato/);
    expect(errore("progetto: P\nfonti: []\n")).toMatch(/fonti/);
    expect(errore("progetto: P\nid_citabili: '(['\n")).toMatch(/id_citabili/);
    expect(errore("progetto: P\ntipi:\n  t: { fonte: a.md, formato: righe }\n")).toMatch(/richiede un modello/);
  });
});

describe("leggiMarkdown", () => {
  it("separa l'intestazione YAML mantenendo i numeri di riga", () => {
    const m = leggiMarkdown("---\nnome: X\n---\n\n# Titolo\n\nVedi [a](a.md).\n");
    expect(m.intestazioneYaml).toEqual({ nome: "X" });
    expect(m.titolo).toBe("Titolo"); // solo `titolo` o `title` nell'intestazione sostituiscono l'H1
    expect(m.collegamenti[0]!.riga).toBe(7);
  });

  it("trova intestazioni, link e tabelle con la sezione", () => {
    const m = leggiMarkdown("# Uno\n\n## Due\n\n| A | B |\n|---|---|\n| 1 | [x](y.md) |\n");
    expect(m.intestazioni.map((h) => [h.livello, h.testo, h.riga])).toEqual([
      [1, "Uno", 1],
      [2, "Due", 3],
    ]);
    expect(m.tabelle[0]).toMatchObject({ sezione: "Due", colonne: ["A", "B"], righe: [{ celle: ["1", "x"], riga: 7 }] });
    expect(m.collegamenti).toEqual([{ url: "y.md", testo: "x", riga: 7 }]);
  });

  it("segnala un'intestazione YAML rotta senza fermarsi", () => {
    const m = leggiMarkdown("---\nnome: [\n---\n# T\n");
    expect(m.erroreYaml).not.toBeNull();
    expect(m.titolo).toBe("T");
  });
});

describe("viste", () => {
  it("legge le viste con i default e le passa all'indice", () => {
    const s = leggiSchema("progetto: P\nviste:\n  - { nome: Pipeline, di: persona, dove: 'ruoli~investitore', colonne: stadio }\n  - { nome: Lavoro, di: [task] }\n");
    expect(s.viste).toEqual([
      { nome: "Pipeline", tipo: "kanban", di: ["persona"], dove: "ruoli~investitore", colonne: "stadio" },
      { nome: "Lavoro", tipo: "kanban", di: ["task"], colonne: "stato" },
    ]);
  });
});

describe("categoria e ruolo", () => {
  it("accetta una categoria libera e un ruolo per tipo", () => {
    const s = leggiSchema("progetto: P\ncategoria: personale\ntipi:\n  cosa:\n    fonte: a.md\n    formato: documento\n    ruolo: task\n");
    expect(s.categoria).toBe("personale");
    expect(s.tipi.cosa!.ruolo).toBe("task");
  });

  it("rifiuta un ruolo che non esiste", () => {
    expect(() => leggiSchema("progetto: P\ntipi:\n  cosa:\n    fonte: a.md\n    formato: documento\n    ruolo: fase\n")).toThrow(/ruolo/);
  });
});
