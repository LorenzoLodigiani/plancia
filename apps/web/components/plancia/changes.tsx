import Link from "next/link";
import type { Commit } from "@plancia/core";
import type { DocumentoBreve } from "@/lib/dati";
import { hrefDocumento } from "@/lib/percorsi";
import { Vuoto } from "./pagina";

/** Quando, in breve: "14:32" oggi, "ieri 18:40", altrimenti "11 nov". */
function quando(data: Date, adesso: Date): string {
  const giorno = (d: Date) => d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" });
  const ora = data.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  if (giorno(data) === giorno(adesso)) return ora;
  if (giorno(data) === giorno(new Date(adesso.getTime() - 86_400_000))) return `ieri ${ora}`;
  return data.toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "Europe/Rome" });
}

/** I commit come una sequenza: ora, autore, messaggio, documenti toccati (quelli indicizzati, come link). */
export function ListaCambiamenti({ ws, commit, documenti }: { ws: string; commit: Commit[]; documenti: DocumentoBreve[] }) {
  if (commit.length === 0) return <Vuoto>Nessun commit negli ultimi 30 giorni, o l'indice non li ha ancora ricevuti.</Vuoto>;
  const perPercorso = new Map(documenti.map((d) => [d.percorso, d]));
  const adesso = new Date();
  return (
    <ol className="grid grid-cols-1">
      {commit.map((c) => {
        const toccati = c.file.map((f) => perPercorso.get(f)).filter((d): d is DocumentoBreve => Boolean(d));
        const altri = c.file.length - toccati.length;
        return (
          <li key={c.sha} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 border-b py-2.5 last:border-b-0">
            <span className="pt-0.5 font-mono text-[0.7rem] text-muted-foreground tabular-nums">{quando(new Date(c.data), adesso)}</span>
            <div className="grid min-w-0 grid-cols-1 gap-1">
              <p className="text-sm">
                <span className="font-medium">{c.autore}</span>
                <span className="text-muted-foreground"> · </span>
                <span className="break-words">{c.messaggio}</span>
              </p>
              {(toccati.length > 0 || altri > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {toccati.slice(0, 4).map((d) => (
                    <Link key={d.percorso} href={hrefDocumento(ws, d.percorso)} className="max-w-56 truncate rounded-sm border px-1.5 py-px font-mono text-[0.68rem] text-muted-foreground hover:border-primary/40 hover:text-primary" title={d.percorso}>
                      {d.percorso}
                    </Link>
                  ))}
                  {toccati.length > 4 && <span className="font-mono text-[0.68rem] text-muted-foreground">+{toccati.length - 4}</span>}
                  {altri > 0 && <span className="font-mono text-[0.68rem] text-muted-foreground">{altri} {altri === 1 ? "file fuori indice" : "file fuori indice"}</span>}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Quanti file toccati per area: "business 8 · prodotto 3". */
export function perArea(commit: Commit[], documenti: DocumentoBreve[]): [string, number][] {
  const area = new Map(documenti.map((d) => [d.percorso, d.area ?? "altro"]));
  const conta = new Map<string, number>();
  for (const c of commit) for (const f of new Set(c.file)) if (area.has(f)) conta.set(area.get(f)!, (conta.get(area.get(f)!) ?? 0) + 1);
  return [...conta].sort((a, b) => b[1] - a[1]);
}
