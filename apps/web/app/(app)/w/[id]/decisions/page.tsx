import Link from "next/link";
import type { Oggetto } from "@plancia/core";
import { CircleDot, History, Quote, Scale } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RigaDecisione } from "@/components/plancia/decisioni-riga";
import { Cifra, Intestazione, Vuoto } from "@/components/plancia/pagina";
import { ruoloDi, statoAperto } from "@/lib/convenzioni";
import { fonte, ruoliDi } from "@/lib/dati";
import { senzaPrefissoId, sostituzioni, testoPiano } from "@/lib/lavoro";
import { hrefOggetto } from "@/lib/percorsi";
import { contaCitazioni } from "@/lib/vista";

export const metadata = { title: "Decisioni · Plancia" };

/** Le più recenti in alto: data se c'è, altrimenti l'ordine nel file al contrario. */
function recentiPrima(a: Oggetto, b: Oggetto): number {
  const da = typeof a.campi["data"] === "string" ? (/\d{4}-\d{2}-\d{2}/.exec(a.campi["data"])?.[0] ?? "") : "";
  const db = typeof b.campi["data"] === "string" ? (/\d{4}-\d{2}-\d{2}/.exec(b.campi["data"])?.[0] ?? "") : "";
  return db.localeCompare(da) || b.riga - a.riga;
}

export default async function Decisioni({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await fonte();
  const [oggetti, legami, ruoli] = await Promise.all([f.oggetti(id), f.legami(id), ruoliDi(id)]);

  const decisioni = oggetti.filter((o) => ruoloDi(o.tipo, ruoli) === "decisione");
  const perChiave = new Map(oggetti.map((o) => [o.chiave, o]));
  const citazioni = contaCitazioni(legami);
  const { superataDa, sostituisce } = sostituzioni(legami);

  const superate = decisioni.filter((d) => superataDa.has(d.chiave)).sort(recentiPrima);
  const correnti = decisioni.filter((d) => !superataDa.has(d.chiave));
  const aperte = correnti.filter((d) => statoAperto(d.stato));
  const prese = correnti.filter((d) => !statoAperto(d.stato)).sort(recentiPrima);
  // Le aperte nell'ordine del file: di solito è l'ordine di urgenza.
  aperte.sort((a, b) => a.riga - b.riga);

  const piuCitata = [...correnti].sort((a, b) => (citazioni.get(b.chiave) ?? 0) - (citazioni.get(a.chiave) ?? 0))[0];

  const riga = (d: Oggetto) => (
    <RigaDecisione
      key={d.chiave}
      ws={id}
      decisione={d}
      citazioni={citazioni.get(d.chiave) ?? 0}
      superataDa={superataDa.has(d.chiave) ? perChiave.get(superataDa.get(d.chiave)!) : undefined}
      sostituisce={(sostituisce.get(d.chiave) ?? []).map((k) => perChiave.get(k)).filter((x): x is Oggetto => Boolean(x))}
    />
  );

  if (decisioni.length === 0) {
    return (
      <>
        <Intestazione titolo="Decisioni" />
        <Vuoto>Lo schema di questo progetto non ha un tipo &quot;decisione&quot; (o con <code>ruolo: decisione</code>), oppure il registro è vuoto.</Vuoto>
      </>
    );
  }

  return (
    <>
      <Intestazione titolo="Decisioni" descrizione="Aperte e prese, con quante fonti le citano: più è citata, più cose andrebbero riviste se cambia." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Cifra etichetta="Da decidere" valore={aperte.length} icona={CircleDot} tono="ambra" nota={aperte.length === 1 ? "decisione aperta" : "decisioni aperte"} />
        <Cifra etichetta="Prese" valore={prese.length} icona={Scale} tono="verde" nota={superate.length ? `${superate.length} superate da decisioni più recenti` : "nessuna superata"} />
        {piuCitata && (
          <Link href={hrefOggetto(id, piuCitata.chiave)} className="col-span-2 min-w-0 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:col-span-1">
            <Cifra
              etichetta="La più citata"
              valore={piuCitata.id ?? `${citazioni.get(piuCitata.chiave) ?? 0}×`}
              icona={Quote}
              evidenza
              nota={
                <span className="line-clamp-1">
                  {citazioni.get(piuCitata.chiave) ?? 0} fonti · {senzaPrefissoId(testoPiano(piuCitata.titolo), piuCitata.id)}
                </span>
              }
            />
          </Link>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Aperte</CardTitle>
          <CardDescription>Nell&apos;ordine del registro.</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {aperte.length ? <ul className="grid grid-cols-1 divide-y divide-border/60">{aperte.map(riga)}</ul> : <Vuoto>Nessuna decisione aperta.</Vuoto>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Prese</CardTitle>
          <CardDescription>Le più recenti in alto.</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {prese.length ? <ul className="grid grid-cols-1 divide-y divide-border/60">{prese.map(riga)}</ul> : <Vuoto>Nessuna decisione presa.</Vuoto>}
        </CardContent>
      </Card>

      {superate.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-4 text-muted-foreground" aria-hidden /> Superate
            </CardTitle>
            <CardDescription>Versioni precedenti di decisioni riaperte o cambiate. Restano per la storia.</CardDescription>
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            <ul className="grid grid-cols-1 divide-y divide-border/60">{superate.map(riga)}</ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
