import Link from "next/link";
import { Search } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { ListaGruppi, RigaNodo } from "@/components/plancia/raggio";
import { IconaTipo } from "@/components/plancia/tipo";
import { fonte } from "@/lib/dati";
import { hrefDocumento } from "@/lib/percorsi";
import { estratto, nodiPerChiave, raggio } from "@/lib/vista";

export const metadata = { title: "Cerca · Plancia" };

/** Evidenzia la parola cercata dentro un estratto. */
function ConEvidenza({ testo, cercato }: { testo: string; cercato: string }) {
  const i = testo.toLowerCase().indexOf(cercato.toLowerCase());
  if (i === -1) return <>{testo}</>;
  return (
    <>
      {testo.slice(0, i)}
      <mark className="rounded bg-violet-100 px-0.5 text-violet-900">{testo.slice(i, i + cercato.length)}</mark>
      {testo.slice(i + cercato.length)}
    </>
  );
}

export default async function Cerca({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const { id } = await params;
  const q = ((await searchParams).q ?? "").trim();
  const f = await fonte();

  const campo = (
    <form action={`/w/${id}/cerca`} role="search" className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        name="q"
        defaultValue={q}
        autoFocus={!q}
        placeholder="Una parola, un nome, un ID come D12 o T5"
        aria-label="Cerca"
        className="h-12 w-full rounded-xl border bg-card pr-4 pl-12 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
      />
    </form>
  );

  if (!q) {
    return (
      <>
        <Intestazione titolo="Cerca" descrizione="In tutto l'indice: titoli di task e decisioni, ID e testo dei documenti." />
        {campo}
      </>
    );
  }

  const [documenti, oggetti, legami, trovati] = await Promise.all([f.documenti(id), f.oggetti(id), f.legami(id), f.cercaDocumenti(id, q)]);
  const nodi = nodiPerChiave(documenti, oggetti);
  const ql = q.toLowerCase();

  const perId = oggetti.filter((o) => o.id?.toLowerCase() === ql);
  const perTitolo = oggetti.filter((o) => !perId.includes(o) && o.titolo.toLowerCase().includes(ql)).slice(0, 40);
  const idNonRisolto = perId.length === 0 && legami.some((l) => l.a.toLowerCase() === `id:${ql}`);
  const chiaveNonRisolta = idNonRisolto ? legami.find((l) => l.a.toLowerCase() === `id:${ql}`)!.a : null;
  const risultati = trovati
    .map((d) => ({ d, occorrenze: d.contenuto.toLowerCase().split(ql).length - 1, estratto: estratto(d.contenuto, q) }))
    .sort((a, b) => b.occorrenze - a.occorrenze);
  const totale = perId.length + perTitolo.length + risultati.length + (idNonRisolto ? 1 : 0);

  return (
    <>
      <Intestazione titolo="Cerca" descrizione={`${totale} risultati per “${q}”`} />
      {campo}

      {perId.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{perId.length === 1 ? `L'oggetto ${perId[0]!.id}` : `Oggetti con ID ${q}`}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1">
              {perId.map((o) => (
                <li key={o.chiave}><RigaNodo ws={id} nodo={nodi.get(o.chiave)!} /></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {chiaveNonRisolta && (
        <Card>
          <CardHeader>
            <CardTitle>{q.toUpperCase()} è citato ma non corrisponde a un oggetto</CardTitle>
            <CardDescription>Forse è chiuso e archiviato, o il suo tipo non è nello schema. Ecco dove compare.</CardDescription>
          </CardHeader>
          <CardContent>
            <ListaGruppi ws={id} gruppi={raggio(chiaveNonRisolta, legami, nodi)} vuoto="Nessuna citazione." />
          </CardContent>
        </Card>
      )}

      {perTitolo.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Oggetti</CardTitle>
            <CardDescription>{perTitolo.length} con “{q}” nel titolo.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1">
              {perTitolo.map((o) => (
                <li key={o.chiave}><RigaNodo ws={id} nodo={nodi.get(o.chiave)!} /></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {risultati.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Documenti</CardTitle>
            <CardDescription>{risultati.length} documenti contengono “{q}”.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1 gap-1">
              {risultati.map(({ d, occorrenze, estratto: e }) => (
                <li key={d.chiave}>
                  <Link href={hrefDocumento(id, d.percorso)} className="-mx-2 flex min-w-0 gap-3 rounded-lg px-2 py-2.5 hover:bg-accent/60">
                    <IconaTipo tipo={d.tipo ?? "documento"} dimensione="sm" className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium">{d.titolo}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{occorrenze > 0 ? `${occorrenze}×` : "nel titolo"}</span>
                      </span>
                      <span className="block truncate font-mono text-[0.7rem] text-muted-foreground">{d.percorso}</span>
                      {e && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground"><ConEvidenza testo={e} cercato={q} /></span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {totale === 0 && <Vuoto>Nessun risultato per “{q}”. Prova con un'altra parola o con un ID.</Vuoto>}
    </>
  );
}
