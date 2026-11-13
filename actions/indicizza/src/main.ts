/**
 * Entrata dell'Action `indicizza`. Legge lo schema, scarica solo i percorsi dichiarati, costruisce
 * l'indice con @plancia/core e lo manda compresso all'API della Plancia.
 *
 * Variabili: PLANCIA_URL, PLANCIA_TOKEN, PLANCIA_SCHEMA (default .plancia/schema.yaml).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { costruisciIndice, leggiSchema, riepilogo, type Diagnosi } from "@plancia/core";
import { commitRecenti } from "@plancia/core/git";
import { applicaSparse, modelliSparse, sorgenteGit } from "./git.ts";

const url = obbligatoria("PLANCIA_URL").replace(/\/$/, "");
const token = obbligatoria("PLANCIA_TOKEN");
const radice = process.env.GITHUB_WORKSPACE ?? process.cwd();
const fileSchema = process.env.PLANCIA_SCHEMA || ".plancia/schema.yaml";

const schema = leggiSchema(await readFile(path.join(radice, fileSchema), "utf8"));
const modelli = modelliSparse(schema);
applicaSparse(radice, modelli);
if (!modelli) console.log("Glob non traducibili in sparse-checkout: scarico tutto il repo.");

const t0 = performance.now();
const indice = await costruisciIndice(sorgenteGit(radice), schema);
const durataMs = Math.round(performance.now() - t0);
// Gli ultimi 30 giorni di commit, per "cosa è cambiato" e l'attività in Oggi.
indice.commit = commitRecenti(radice, { giorni: 30, massimo: 400 });
console.log(riepilogo(indice, durataMs));
console.log(`${indice.commit.length} commit negli ultimi 30 giorni, ${indice.viste.length} viste`);
annota(indice.diagnostica);

const corpo = gzipSync(JSON.stringify({ indice, commit: process.env.GITHUB_SHA ?? null, durataMs }));
console.log(`\nInvio ${(corpo.length / 1024).toFixed(0)} KB compressi a ${url}/api/indice`);
const risposta = await fetch(`${url}/api/indice`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "content-encoding": "gzip" },
  body: corpo,
});
const testo = await risposta.text();
if (!risposta.ok) {
  console.log(`::error::La Plancia ha risposto ${risposta.status}: ${testo}`);
  process.exit(1);
}
console.log(`Indice salvato: ${testo}`);

function obbligatoria(nome: string): string {
  const v = process.env[nome];
  if (!v) {
    console.log(`::error::Manca ${nome}`);
    process.exit(1);
  }
  return v;
}

/** Gli avvisi diventano annotazioni sul commit (le prime 20, per non coprire tutto). */
function annota(diagnostica: Diagnosi[]) {
  const pulisci = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  for (const d of diagnostica.filter((d) => d.livello !== "info").slice(0, 20)) {
    const parametri = [...(d.percorso ? [`file=${d.percorso}`, `line=${d.riga ?? 1}`] : []), `title=Plancia · ${d.codice}`];
    console.log(`::${d.livello === "errore" ? "error" : "warning"} ${parametri.join(",")}::${pulisci(d.messaggio)}`);
  }
}
