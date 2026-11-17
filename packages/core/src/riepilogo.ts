import type { Indice } from "./modello.ts";

/** Un riepilogo compatto dell'indice: lo stampano la prova locale e l'Action. */
export function riepilogo(ix: Indice, ms: number): string {
  const out: string[] = [];
  const token = ix.documenti.reduce((s, d) => s + d.token, 0);
  out.push(`${ix.progetto}${ix.categoria ? ` [${ix.categoria}]` : ""}: ${ix.documenti.length} documenti (~${token.toLocaleString("it-IT")} token), ${ix.oggetti.length} oggetti, ${ix.legami.length} legami, in ${ms} ms`);

  out.push("", "Oggetti per tipo");
  for (const tipo of [...new Set(ix.oggetti.map((o) => o.tipo))]) {
    const lista = ix.oggetti.filter((o) => o.tipo === tipo);
    const conId = lista.filter((o) => o.id).length;
    const stati = conta(lista.map((o) => o.stato ?? "—"));
    out.push(`  ${tipo.padEnd(16)} ${String(lista.length).padStart(4)}  con ID ${conId}  · ${stati}`);
  }

  const ruoli = Object.entries(ix.ruoli ?? {});
  if (ruoli.length) out.push("", "Ruoli", `  ${ruoli.map(([t, r]) => (t === r ? t : `${t} → ${r}`)).join(" · ")}`);

  out.push("", "Legami per tipo");
  out.push(`  ${conta(ix.legami.map((l) => l.tipo))}`);
  const cita = ix.legami.filter((l) => l.tipo === "cita");
  out.push(`  citazioni risolte ${cita.filter((l) => l.risolto).length} su ${cita.length}`);

  const perDestinazione = new Map<string, Set<string>>();
  for (const l of cita) {
    const doc = l.percorso;
    perDestinazione.set(l.a, (perDestinazione.get(l.a) ?? new Set()).add(doc));
  }
  const top = [...perDestinazione].sort((a, b) => b[1].size - a[1].size).slice(0, 10);
  out.push("", "ID più citati (documenti distinti)");
  out.push("  " + top.map(([k, s]) => `${k} ${s.size}`).join(" · "));

  const pesanti = [...ix.documenti].sort((a, b) => b.token - a.token).slice(0, 5);
  out.push("", "Documenti più pesanti");
  for (const d of pesanti) out.push(`  ${String(d.token).padStart(7)}  ${d.percorso}`);

  out.push("", "Diagnostica");
  const perCodice = new Map<string, typeof ix.diagnostica>();
  for (const d of ix.diagnostica) perCodice.set(d.codice, [...(perCodice.get(d.codice) ?? []), d]);
  if (perCodice.size === 0) out.push("  nessun problema");
  for (const [codice, lista] of perCodice) {
    out.push(`  ${codice} (${lista.length})`);
    for (const d of lista.slice(0, 5)) out.push(`    ${d.percorso ? `${d.percorso}:${d.riga ?? ""}  ` : ""}${d.messaggio}`);
    if (lista.length > 5) out.push(`    … e altri ${lista.length - 5}`);
  }
  return out.join("\n");
}

function conta(valori: string[]): string {
  const m = new Map<string, number>();
  for (const v of valori) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ");
}
