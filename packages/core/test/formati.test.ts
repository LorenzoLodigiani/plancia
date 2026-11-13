import { describe, expect, it } from "vitest";
import { costruisciIndice, leggiSchema, sorgenteInMemoria } from "../src/index.ts";

const indice = (schema: string, file: Record<string, string>) => costruisciIndice(sorgenteInMemoria(file), leggiSchema(schema));

describe("tabella", () => {
  const schema = `
progetto: P
tipi:
  decisione: { fonte: d.md, formato: tabella, id: 'D\\d+', sezioni: { "Decisioni prese": presa } }
  bloccante: { fonte: d.md, formato: tabella, id: 'B\\d+', sezioni: { "Serve da te": aperto } }
id_citabili: '\\b([DB]\\d+)\\b'
`;
  const d = [
    "## Decisioni prese",
    "",
    "| Data | Decisione | Dove |",
    "|---|---|---|",
    "| 2026-11-10 | D1: contratto minimo annuo | vedi D7 |",
    "| 2026-11-11 | Niente piloti gratuiti, legata a D1 | — |",
    "",
    "## ⛔ Serve da te (bloccanti)",
    "",
    "| # | Cosa |",
    "|---|---|",
    "| B3 | Trovare un consulente |",
  ].join("\n");

  it("trova l'ID all'inizio di una cella qualsiasi, non a metà testo", async () => {
    const ix = await indice(schema, { "d.md": d });
    const decisioni = ix.oggetti.filter((o) => o.tipo === "decisione");
    expect(decisioni.map((o) => o.id)).toEqual(["D1", null]);
    expect(decisioni[0]!.titolo).toBe("D1: contratto minimo annuo");
  });

  it("riconosce una sezione che comincia con un'emoji", async () => {
    const ix = await indice(schema, { "d.md": d });
    expect(ix.oggetti.find((o) => o.chiave === "bloccante:B3")).toMatchObject({ stato: "aperto", titolo: "Trovare un consulente" });
  });

  it("la riga senza ID cita la decisione che nomina", async () => {
    const ix = await indice(schema, { "d.md": d });
    const cita = ix.legami.filter((l) => l.tipo === "cita" && l.a === "decisione:D1");
    expect(cita.map((l) => l.da)).toEqual(["decisione:d.md#6"]);
  });
});
