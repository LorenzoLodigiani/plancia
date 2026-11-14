import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { costruisciIndice, leggiSchema, potatura, type Indice } from "@plancia/core";
import { sorgenteLocale } from "@plancia/core/locale";
import { beforeAll, describe, expect, it } from "vitest";
import { colonneDelRegistro, collegamentiDelRegistro, filtraRegistro, filtriDelRegistro, oggettiDelRegistro, registriDi, slugRegistro, valoriFiltro } from "@/lib/registro";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
let indice: Indice;
beforeAll(async () => {
  const schema = leggiSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  indice = await costruisciIndice(sorgenteLocale(DEMO, potatura(schema)), schema);
});

const registro = (slug: string) => {
  const r = registriDi(indice.viste).find((x) => x.slug === slug)!;
  return { vista: r.vista, oggetti: oggettiDelRegistro(r.vista, indice.oggetti) };
};

describe("registri", () => {
  it("fa una pagina per ogni vista registro, con un indirizzo dal nome", () => {
    expect(registriDi(indice.viste).map((r) => r.slug)).toEqual(["contatti", "clienti"]);
    expect(slugRegistro("Società & Enti")).toBe("societa-enti");
  });

  it("mostra i campi della vista, oppure i primi compilati senza ripetere il nome", () => {
    const clienti = registro("clienti");
    expect(colonneDelRegistro(clienti.vista, clienti.oggetti)).toEqual(["settore", "referente", "via", "prossimo_passo"]);
    const contatti = registro("contatti");
    expect(colonneDelRegistro({ ...contatti.vista, campi: undefined }, contatti.oggetti)).toEqual(["ruolo_e_organizzazione", "categoria", "prossimo_passo"]);
  });

  it("filtra per i campi dichiarati, contando i valori, e divide le celle con più valori", () => {
    const contatti = registro("contatti");
    const [categoria, stadio] = filtriDelRegistro(contatti.vista, contatti.oggetti);
    expect(categoria).toEqual({ campo: "categoria", valori: [{ valore: "cliente", nome: "cliente", conta: 2 }, { valore: "collaboratore", nome: "collaboratore", conta: 1 }, { valore: "partner", nome: "partner", conta: 1 }] });
    // Lo stadio di Giulia sta nella riga degli sponsor: conta lo stesso.
    expect(stadio!.valori).toEqual([{ valore: "contatto", nome: "contatto", conta: 1 }]);
    const finto = { ...contatti.oggetti[0]!, campi: { categoria: "advisor, esperto di settore" } };
    expect(valoriFiltro(finto, "categoria")).toEqual(["advisor", "esperto di settore"]);
  });

  it("cerca nel titolo, nei campi e nelle righe degli altri file, senza accenti né maiuscole", () => {
    const { oggetti } = registro("contatti");
    expect(filtraRegistro(oggetti, "SPONSORIZZAZIONE", {}).map((o) => o.titolo)).toEqual(["Giulia Bianchi (Pedali Veloci)"]);
    expect(filtraRegistro(oggetti, "bar centrale", {}).map((o) => o.titolo)).toEqual(["Paolo Neri"]);
    expect(filtraRegistro(oggetti, null, { categoria: "cliente" })).toHaveLength(2);
  });

  it("separa i collegamenti con gli altri registri dal resto", () => {
    const chiavi = new Set(indice.oggetti.filter((o) => o.tipo === "contatto" || o.tipo === "cliente").map((o) => o.chiave));
    const c = collegamentiDelRegistro(["contatto:paolo-neri"], indice.legami, chiavi).get("contatto:paolo-neri")!;
    expect(c.registri).toEqual(expect.arrayContaining(["cliente:bar-centrale", "contatto:giulia-bianchi-pedali-veloci"]));
    expect(c.altri).toEqual(expect.arrayContaining([{ tipo: "documento", conta: expect.any(Number) }]));
  });
});
