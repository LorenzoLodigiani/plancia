import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { leggiMarkdown } from "@plancia/core";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DocumentoMarkdown } from "@/components/plancia/documento-markdown";
import { Intestazione } from "@/components/plancia/pagina";
import { ListaGruppi, RigaNodo } from "@/components/plancia/raggio";
import { IconaTipo, nomeTipo } from "@/components/plancia/tipo";
import { etichetteDi, fonte } from "@/lib/dati";
import { formattaToken, percorsoDaSegmenti, senzaIntestazioneYaml, valoreCampo, vociIndice } from "@/lib/documenti";
import { hrefWorkspace } from "@/lib/percorsi";
import { contaCitazioni, nodiPerChiave, nodoDi, raggio, uscenti } from "@/lib/vista";

export async function generateMetadata({ params }: { params: Promise<{ percorso: string[] }> }) {
  const { percorso } = await params;
  return { title: `${percorsoDaSegmenti(percorso).split("/").pop()} · Plancia` };
}

export default async function LettoreDocumento({ params }: { params: Promise<{ id: string; percorso: string[] }> }) {
  const { id, percorso: segmenti } = await params;
  const percorso = percorsoDaSegmenti(segmenti);
  const f = await fonte();
  const [doc, documenti, oggetti, legami, etichette] = await Promise.all([f.documento(id, percorso), f.documenti(id), f.oggetti(id), f.legami(id), etichetteDi(id)]);
  if (!doc) notFound();

  const nodi = nodiPerChiave(documenti, oggetti);
  const indicizzati = new Set(documenti.map((d) => d.percorso));
  const campiYaml = leggiMarkdown(doc.contenuto).intestazioneYaml;
  const indice = vociIndice(doc.intestazioni);
  const nelDocumento = oggetti.filter((o) => o.percorso === percorso).sort((a, b) => a.riga - b.riga);
  const cita = uscenti(doc.chiave, legami, nodi);
  // Chi cita il documento, oppure uno degli oggetti che contiene, conta come "citato da".
  const citatoDa = raggio(doc.chiave, legami, nodi);
  const nCitato = contaCitazioni(legami).get(doc.chiave) ?? 0;

  return (
    <>
      <Intestazione
        sopra={
          <Link href={hrefWorkspace(id, "documenti")} className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-4" /> Documenti
          </Link>
        }
        titolo={
          <span className="flex items-center gap-3">
            <IconaTipo tipo={doc.tipo ?? "documento"} dimensione="lg" />
            <span className="min-w-0">{doc.titolo}</span>
          </span>
        }
        descrizione={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-xs break-all">{doc.percorso}</span>
            {doc.area && <span className="capitalize">{doc.area}</span>}
            {doc.tipo && <span>{nomeTipo(doc.tipo, false, etichette)}</span>}
            <span>{formattaToken(doc.token)}</span>
            <span>citato da {nCitato}</span>
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="min-w-0 gap-0 py-0">
          <CardContent className="min-w-0 px-5 py-6 sm:px-8 sm:py-8">
            {campiYaml && Object.keys(campiYaml).length > 0 && (
              <dl className="mb-8 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-4 py-3 text-sm">
                {Object.entries(campiYaml).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="font-mono text-xs leading-5 text-muted-foreground">{k}</dt>
                    <dd className="min-w-0 break-words">{valoreCampo(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <DocumentoMarkdown ws={id} percorso={percorso} testo={senzaIntestazioneYaml(doc.contenuto)} indicizzati={indicizzati} />
          </CardContent>
        </Card>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto [&>*]:shrink-0">
          {indice.length > 1 && (
            <Card size="sm" className="gap-2">
              <CardHeader>
                <CardTitle className="text-sm">In questa pagina</CardTitle>
              </CardHeader>
              <CardContent>
                <nav>
                  <ul className="grid gap-0.5 text-sm">
                    {indice.map((v) => (
                      <li key={v.slug}>
                        <a href={`#${v.slug}`} className={`block truncate rounded-md py-1 text-muted-foreground hover:text-primary ${v.livello === 3 ? "pl-4 text-[0.8rem]" : ""}`}>
                          {v.testo}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </CardContent>
            </Card>
          )}

          {nelDocumento.length > 0 && (
            <Card size="sm" className="gap-2">
              <CardHeader>
                <CardTitle className="flex items-baseline justify-between text-sm">
                  Oggetti nel documento <span className="text-xs font-normal text-muted-foreground tabular-nums">{nelDocumento.length}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid max-h-80 grid-cols-1 overflow-y-auto pr-1">
                  {nelDocumento.map((o) => (
                    <li key={o.chiave}>
                      <RigaNodo ws={id} nodo={nodoDi(nodi, o.chiave)} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card size="sm" className="gap-2">
            <CardHeader>
              <CardTitle className="text-sm">Citato da</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <ListaGruppi ws={id} gruppi={citatoDa} vuoto="Nessun documento o oggetto lo cita." />
            </CardContent>
          </Card>

          <Card size="sm" className="gap-2">
            <CardHeader>
              <CardTitle className="text-sm">Cita</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <ListaGruppi ws={id} gruppi={cita} vuoto="Non cita altri documenti o oggetti." />
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
