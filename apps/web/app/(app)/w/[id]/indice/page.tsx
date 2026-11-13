import Link from "next/link";
import { Clock, FileText, GitCommitHorizontal, Link2, Shapes } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Cifra, Intestazione, Vuoto } from "@/components/plancia/pagina";
import { fonte } from "@/lib/dati";
import { hrefDocumento } from "@/lib/percorsi";

export const metadata = { title: "Indice · Plancia" };

const SPIEGAZIONI: Record<string, string> = {
  "link-rotto": "Link Markdown verso un file che non esiste nel repo.",
  "id-ambiguo": "Un ID che corrisponde a più oggetti: le sue citazioni non si possono attribuire.",
  "id-duplicato": "Lo stesso ID in file diversi dello stesso tipo.",
  "id-superato": "Lo stesso ID più volte nello stesso file: vale una riga, le altre sono superate.",
  "oggetto-senza-id": "Oggetti senza ID: si leggono, ma per modificarli da qui serviranno identità stabili.",
  "fonte-vuota": "Un tipo dello schema che non trova file.",
  "fonte-non-indicizzata": "I file di un tipo sono esclusi dai percorsi indicizzati.",
  "yaml-non-valido": "Intestazione YAML che non si riesce a leggere.",
};

export default async function Indice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await fonte();
  const [ws, ultima, documenti] = await Promise.all([f.workspace(id), f.ultimaIndicizzazione(id), f.documenti(id)]);
  const github = ws && !ws.repo.startsWith("anteprima/") ? `https://github.com/${ws.repo}` : null;
  const indicizzati = new Set(documenti.map((d) => d.percorso));

  const perCodice = new Map<string, NonNullable<typeof ultima>["diagnostica"]>();
  for (const d of ultima?.diagnostica ?? []) perCodice.set(d.codice, [...(perCodice.get(d.codice) ?? []), d]);
  const gruppi = [...perCodice].sort((a, b) => (a[1][0]!.livello === "info" ? 1 : 0) - (b[1][0]!.livello === "info" ? 1 : 0) || b[1].length - a[1].length);

  return (
    <>
      <Intestazione
        titolo="Indice"
        descrizione={
          <>
            Si ricostruisce da capo a ogni push su{" "}
            {github ? <a href={`${github}/tree/${ws!.branch}`} className="font-mono text-foreground hover:text-primary" target="_blank" rel="noreferrer">{ws!.repo}@{ws!.branch}</a> : <span className="font-mono">{ws?.repo}</span>}
            . Il repo resta la verità.
          </>
        }
      />

      {ultima ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Cifra etichetta="Documenti" valore={ultima.documenti.toLocaleString("it-IT")} icona={FileText} tono="grigio" />
            <Cifra etichetta="Oggetti" valore={ultima.oggetti.toLocaleString("it-IT")} icona={Shapes} tono="blu" />
            <Cifra etichetta="Legami" valore={ultima.legami.toLocaleString("it-IT")} icona={Link2} tono="grigio" />
            <Cifra
              etichetta="Ultima indicizzazione"
              valore={new Date(ultima.ricevuta_il).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })}
              nota={ultima.durata_ms !== null ? `lettura in ${ultima.durata_ms.toLocaleString("it-IT")} ms` : undefined}
              icona={Clock}
              tono="verde"
            />
          </div>
          {ultima.commit_sha && (
            <p className="-mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <GitCommitHorizontal className="size-4" aria-hidden />
              commit{" "}
              {github ? (
                <a href={`${github}/commit/${ultima.commit_sha}`} target="_blank" rel="noreferrer" className="font-mono text-foreground hover:text-primary">{ultima.commit_sha.slice(0, 7)}</a>
              ) : (
                <span className="font-mono">{ultima.commit_sha.slice(0, 7)}</span>
              )}
            </p>
          )}
        </>
      ) : (
        <Vuoto>Mai indicizzato. Serve un push sul repo con il workflow di Plancia, oppure “Run workflow” su GitHub.</Vuoto>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Da sistemare nel repo</CardTitle>
          <CardDescription>Quello che l'indicizzatore ha notato. Si corregge nei file; al prossimo push sparisce da qui.</CardDescription>
        </CardHeader>
        <CardContent>
          {gruppi.length === 0 ? (
            <Vuoto>Nessun problema.</Vuoto>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {gruppi.map(([codice, lista]) => (
                <section key={codice} className="grid grid-cols-1 gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={lista[0]!.livello === "info" ? "secondary" : "outline"} className="font-mono">{codice}</Badge>
                    <span className="text-sm text-muted-foreground tabular-nums">{lista.length}</span>
                  </div>
                  {SPIEGAZIONI[codice] && <p className="text-sm text-muted-foreground">{SPIEGAZIONI[codice]}</p>}
                  <ul className="grid grid-cols-1 divide-y rounded-lg border">
                    {lista.slice(0, 50).map((d, i) => (
                      <li key={i} className="flex min-w-0 flex-col gap-0.5 px-3 py-2 text-sm sm:flex-row sm:items-baseline sm:gap-3">
                        {d.percorso &&
                          (indicizzati.has(d.percorso) ? (
                            <Link href={hrefDocumento(id, d.percorso)} className="shrink-0 font-mono text-xs text-primary hover:underline">
                              {d.percorso}{d.riga ? `:${d.riga}` : ""}
                            </Link>
                          ) : (
                            <span className="shrink-0 font-mono text-xs text-muted-foreground">{d.percorso}{d.riga ? `:${d.riga}` : ""}</span>
                          ))}
                        <span className="min-w-0">{d.messaggio}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
