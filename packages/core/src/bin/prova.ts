/**
 * Prova dell'indicizzatore su una cartella locale, senza rete e senza database.
 *
 *   npm run prova -- <cartella> [--schema <file>] [--json <file>]
 *
 * Lo schema di default è `<cartella>/.plancia/schema.yaml`. Stampa un riepilogo compatto:
 * quanti oggetti per tipo, quanti legami, gli ID più citati e i problemi trovati.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { costruisciIndice, leggiSchema, potatura, riepilogo } from "../index.ts";
import { commitRecenti } from "../git.ts";
import { sorgenteLocale } from "../sorgente-locale.ts";

const args = process.argv.slice(2);
const opzione = (nome: string) => {
  const i = args.indexOf(nome);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
// npm lancia lo script dentro packages/core: i percorsi si risolvono rispetto a dove l'hai chiamato.
const base = process.env.INIT_CWD ?? process.cwd();
const inBase = (p: string | undefined) => (p ? path.resolve(base, p) : undefined);
const fileSchema = inBase(opzione("--schema"));
const fileJson = inBase(opzione("--json"));
const cartella = args[0];
if (!cartella) {
  console.error("uso: npm run prova -- <cartella> [--schema <file>] [--json <file>]");
  process.exit(2);
}

const radice = path.resolve(base, cartella);
const schema = leggiSchema(await readFile(fileSchema ?? path.join(radice, ".plancia/schema.yaml"), "utf8"));
const t0 = performance.now();
const indice = await costruisciIndice(sorgenteLocale(radice, potatura(schema)), schema);
const ms = Math.round(performance.now() - t0);

// Come l'Action: se la cartella è un repo git, l'indice porta anche gli ultimi commit.
indice.commit = commitRecenti(radice, { giorni: 30, massimo: 400 });
if (fileJson) await writeFile(fileJson, JSON.stringify(indice, null, 2));
console.log(riepilogo(indice, ms));
