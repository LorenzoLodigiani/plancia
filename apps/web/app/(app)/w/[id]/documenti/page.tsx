import Link from "next/link";
import { FileText, Layers, Quote } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Cifra, Intestazione, Vuoto } from "@/components/plancia/pagina";
import { IconaTipo } from "@/components/plancia/tipo";
import { fonte } from "@/lib/dati";
import { compatto, formattaToken } from "@/lib/documenti";
import { hrefDocumento } from "@/lib/percorsi";
import { contaCitazioni } from "@/lib/vista";
import { cn } from "@/lib/utils";

export const metadata = { title: "Documenti · Plancia" };

const ORDINI = [
  { valore: "nome", etichetta: "Percorso" },
  { valore: "peso", etichetta: "Peso" },
  { valore: "citazioni", etichetta: "Citazioni" },
] as const;
type Ordine = (typeof ORDINI)[number]["valore"];

export default async function Documenti({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ordine?: string }> }) {
  const [{ id }, { ordine: o }] = await Promise.all([params, searchParams]);
  const ordine: Ordine = ORDINI.some((x) => x.valore === o) ? (o as Ordine) : "nome";
  const f = await fonte();
  const [documenti, oggetti, legami] = await Promise.all([f.documenti(id), f.oggetti(id), f.legami(id)]);

  if (documenti.length === 0) {
    return (
      <>
        <Intestazione titolo="Documenti" />
        <Vuoto>Nessun documento nell&apos;indice. Compaiono dopo la prima indicizzazione del repo.</Vuoto>
      </>
    );
  }

  const citazioni = contaCitazioni(legami);
  const oggettiPerFile = new Map<string, number>();
  for (const og of oggetti) oggettiPerFile.set(og.percorso, (oggettiPerFile.get(og.percorso) ?? 0) + 1);
  const righe = documenti.map((d) => ({ ...d, citatoDa: citazioni.get(d.chiave) ?? 0, oggetti: oggettiPerFile.get(d.percorso) ?? 0 }));

  const tokenTotali = righe.reduce((s, d) => s + d.token, 0);
  const pesoMassimo = Math.max(...righe.map((d) => d.token));
  const piuCitato = [...righe].sort((a, b) => b.citatoDa - a.citatoDa)[0]!;
  // "Centrale": tra i più pesanti (quarto superiore) e tra i più citati (decimo superiore). Pochi, per contare.
  const soglia = (valori: number[], quota: number) => [...valori].sort((a, b) => a - b)[Math.floor(valori.length * quota)] ?? 0;
  const pesoAlto = soglia(righe.map((d) => d.token), 0.75);
  const citatoAlto = Math.max(5, soglia(righe.map((d) => d.citatoDa), 0.9));

  const confronta = (a: (typeof righe)[number], b: (typeof righe)[number]) =>
    ordine === "peso" ? b.token - a.token : ordine === "citazioni" ? b.citatoDa - a.citatoDa || b.token - a.token : a.percorso.localeCompare(b.percorso, "it");
  const perArea = new Map<string, typeof righe>();
  for (const d of righe) perArea.set(d.area ?? "Altro", [...(perArea.get(d.area ?? "Altro") ?? []), d]);
  const aree = [...perArea].sort(([a], [b]) => (a === "Altro" ? 1 : b === "Altro" ? -1 : a.localeCompare(b, "it")));

  return (
    <>
      <Intestazione
        titolo="Documenti"
        descrizione="Il repo impaginato, in sola lettura. Per cambiare un documento lo si chiede all'agente."
        azioni={
          <nav className="inline-flex rounded-lg border bg-card p-0.5 text-sm" aria-label="Ordina">
            {ORDINI.map((x) => (
              <Link
                key={x.valore}
                href={x.valore === "nome" ? "?" : `?ordine=${x.valore}`}
                aria-current={ordine === x.valore ? "true" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-muted-foreground transition-colors hover:text-foreground",
                  ordine === x.valore && "bg-accent font-medium text-accent-foreground",
                )}
              >
                {x.etichetta}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Cifra etichetta="Documenti" valore={righe.length.toLocaleString("it-IT")} nota={`in ${aree.length} aree`} icona={FileText} tono="grigio" />
        <Cifra etichetta="Peso totale" valore={compatto(tokenTotali)} nota="token per leggere tutto" icona={Layers} tono="viola" />
        <Cifra
          etichetta="Il più citato"
          valore={<span className="block truncate text-lg leading-8">{piuCitato.titolo}</span>}
          nota={`citato da ${piuCitato.citatoDa} fonti`}
          icona={Quote}
          tono="ambra"
        />
      </div>

      {aree.map(([area, lista]) => (
        <section key={area} className="grid min-w-0 grid-cols-1 gap-2">
          <h2 className="flex items-baseline gap-2 px-1 text-sm font-medium">
            <span className="capitalize">{area}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{lista.length}</span>
          </h2>
          <Card className="gap-0 py-1">
            <ul className="divide-y divide-border/70">
              {[...lista].sort(confronta).map((d) => {
                const caldo = d.token >= pesoAlto && d.citatoDa >= citatoAlto;
                return (
                  <li key={d.chiave}>
                    <Link href={hrefDocumento(id, d.percorso)} className="group flex items-center gap-3 px-4 py-3 hover:bg-accent/40">
                      <IconaTipo tipo={d.tipo ?? "documento"} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium group-hover:text-accent-foreground">{d.titolo}</span>
                          {caldo && (
                            <span className="hidden shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[0.7rem] font-medium text-amber-800 ring-1 ring-amber-200 ring-inset sm:inline" title="Pesante e molto citato: conviene tenerlo aggiornato">
                              centrale
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[0.7rem] text-muted-foreground">{d.percorso}</div>
                        <div className="mt-1 flex gap-3 text-xs text-muted-foreground sm:hidden">
                          <span>{formattaToken(d.token)}</span>
                          <span>citato da {d.citatoDa}</span>
                          {d.oggetti > 0 && <span>{d.oggetti} oggetti</span>}
                        </div>
                      </div>
                      <div className="hidden w-32 shrink-0 sm:block" title={formattaToken(d.token)}>
                        <div className="text-right text-xs text-muted-foreground tabular-nums">{formattaToken(d.token)}</div>
                        <div className="mt-1 h-1 rounded-full bg-muted">
                          <div className="h-1 rounded-full bg-primary/60" style={{ width: `${Math.max(3, (d.token / pesoMassimo) * 100)}%` }} />
                        </div>
                      </div>
                      <div className="hidden w-20 shrink-0 text-right sm:block">
                        <div className={cn("text-sm tabular-nums", d.citatoDa >= citatoAlto ? "font-semibold text-primary" : "text-muted-foreground")}>{d.citatoDa}</div>
                        <div className="text-[0.7rem] text-muted-foreground">citato da</div>
                      </div>
                      <div className="hidden w-16 shrink-0 text-right md:block">
                        <div className="text-sm text-muted-foreground tabular-nums">{d.oggetti || "—"}</div>
                        <div className="text-[0.7rem] text-muted-foreground">oggetti</div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ))}
    </>
  );
}
