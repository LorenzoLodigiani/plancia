import Link from "next/link";
import type { Oggetto } from "@plancia/core";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { ListaCambiamenti, perArea } from "@/components/plancia/cambiamenti";
import { BadgeStato, IdOggetto } from "@/components/plancia/stato";
import { IconaTipo } from "@/components/plancia/tipo";
import { Carico, CifraRiga, contaSottoVoci, GraficoAttivita, GrigliaFasi, infoQuadretto, Legenda, LineaScadenze, senzaStatoInCoda, StatoTipo } from "@/components/plancia/oggi";
import { nomeTipo } from "@/components/plancia/tipo";
import { statoAperto, statoBloccato, statoChiuso, statoInCorso, TIPO } from "@/lib/convenzioni";
import { fonte } from "@/lib/dati";
import { attivitaPerGiorno, caricoPerOwner, colonneScadenze, contaStati } from "@/lib/oggi";
import { hrefOggetto, hrefWorkspace } from "@/lib/percorsi";
import { richiediSessione } from "@/lib/supabase";
import { dataScadenza, giorniA, inizioDiIeri, nomina } from "@/lib/vista";

export const metadata = { title: "Oggi · Plancia" };

const GIORNI_ATTIVITA = 30;

interface ConScadenza {
  oggetto: Oggetto;
  data: Date | null;
  giorni: number | null;
}

function etichettaGiorni(g: number): string {
  if (g < -1) return `scaduta da ${-g} giorni`;
  if (g === -1) return "scaduta ieri";
  if (g === 0) return "oggi";
  if (g === 1) return "domani";
  return `tra ${g} giorni`;
}

function Scadenza({ giorni, testo }: { giorni: number | null; testo: unknown }) {
  if (giorni === null) return typeof testo === "string" ? <span className="truncate text-xs text-muted-foreground">{testo}</span> : null;
  const tono = giorni < 0 ? "text-rose-600" : giorni <= 7 ? "text-amber-700" : "text-muted-foreground";
  return <span className={`shrink-0 text-xs font-medium tabular-nums ${tono}`}>{etichettaGiorni(giorni)}</span>;
}

function RigaTask({ ws, voce }: { ws: string; voce: ConScadenza }) {
  const o = voce.oggetto;
  return (
    <li>
      <Link href={hrefOggetto(ws, o.chiave)} className="-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60">
        <IdOggetto id={o.id} className="w-11 text-center" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{o.titolo}</span>
          {typeof o.campi.owner === "string" && <span className="block truncate text-xs text-muted-foreground">{o.campi.owner}</span>}
        </span>
        <span className="hidden sm:block"><BadgeStato stato={o.stato} /></span>
        <Scadenza giorni={voce.giorni} testo={o.campi.entro} />
      </Link>
    </li>
  );
}

export default async function Oggi({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { utente } = await richiediSessione();
  const f = await fonte();
  const oggi = new Date();
  const ieri = inizioDiIeri(oggi);
  const [ws, oggetti, documenti, legami, ultima, recenti] = await Promise.all([
    f.workspace(id),
    f.oggetti(id),
    f.documenti(id),
    f.legami(id),
    f.ultimaIndicizzazione(id),
    f.commit(id, new Date(oggi.getTime() - GIORNI_ATTIVITA * 86_400_000)),
  ]);
  // Da ieri a mezzanotte; se non è cambiato niente, gli ultimi cinque per non lasciare il vuoto.
  const daIeri = recenti.filter((c) => new Date(c.data) >= ieri);
  const cambiamenti = daIeri.length > 0 ? daIeri : recenti.slice(0, 5);
  const aree = perArea(cambiamenti, documenti);
  const task = oggetti.filter((o) => o.tipo === TIPO.task && !statoChiuso(o.stato));
  const conScadenza: ConScadenza[] = task.map((o) => {
    const data = dataScadenza(o.campi.entro);
    return { oggetto: o, data, giorni: data ? giorniA(data, oggi) : null };
  });
  const perScadenza = (a: ConScadenza, b: ConScadenza) =>
    (a.giorni ?? Infinity) - (b.giorni ?? Infinity) || (statoInCorso(b.oggetto.stato) ? 1 : 0) - (statoInCorso(a.oggetto.stato) ? 1 : 0);
  const imminenti = conScadenza.filter((t) => t.giorni !== null && t.giorni <= 14).sort(perScadenza);
  const scadute = imminenti.filter((t) => t.giorni! < 0).length;
  const mie = conScadenza.filter((t) => nomina(t.oggetto.campi.owner, utente.nome)).sort(perScadenza);

  const blocchi = oggetti.filter((o) => statoBloccato(o.stato) || (o.tipo === TIPO.bloccante && !statoChiuso(o.stato)));
  const decisioniAperte = oggetti.filter((o) => o.tipo === TIPO.decisione && statoAperto(o.stato));

  // Avanzamento: gli oggetti con stato che non sono task, decisioni o bloccanti (es. le fasi), per file.
  const tipiTrattati = new Set<string>([TIPO.task, TIPO.decisione, TIPO.bloccante]);
  const perFile = new Map<string, Oggetto[]>();
  for (const o of oggetti) if (o.stato && !tipiTrattati.has(o.tipo)) perFile.set(o.percorso, [...(perFile.get(o.percorso) ?? []), o]);
  const titoli = new Map(documenti.map((d) => [d.percorso, d.titolo]));
  const etichette = ultima?.etichette ?? {};
  const contesto = { etichette, titoliDoc: titoli, sottoVoci: contaSottoVoci(legami) };
  const avanzamento = [...perFile]
    .map(([percorso, lista]) => ({
      percorso,
      // "Fase 0 · Fondamenta — 🟡": lo stato è già nei quadretti.
      titolo: senzaStatoInCoda(titoli.get(percorso) ?? percorso),
      quadretti: lista.map((o) => infoQuadretto(id, o, contesto)),
      conteggio: contaStati(lista),
    }))
    .sort((a, b) => a.percorso.localeCompare(b.percorso, "it", { numeric: true }));

  // Stato in testa: le task (anche chiuse) e ogni altro tipo con uno stato, nell'ordine dello schema.
  const tipiConStato = [TIPO.task as string, ...new Set(oggetti.filter((o) => o.stato && !tipiTrattati.has(o.tipo)).map((o) => o.tipo))];
  const statoPerTipo = tipiConStato
    .map((t) => ({ tipo: t, conteggio: contaStati(oggetti.filter((o) => o.tipo === t)) }))
    .filter((t) => t.conteggio.totale > 0);
  const linea = colonneScadenze(conScadenza, 14);
  const carico = caricoPerOwner(task);
  const attivita = attivitaPerGiorno(recenti, documenti, GIORNI_ATTIVITA, oggi);
  const ultimaSettimana = recenti.filter((c) => new Date(c.data).getTime() >= oggi.getTime() - 7 * 86_400_000).length;

  // Senza task proprie, la seconda lista mostra le altre aperte: le prime in scadenza sono già sopra.
  const giaSopra = new Set(imminenti.slice(0, 6).map((t) => t.oggetto.chiave));
  const elencoTask = mie.length > 0 ? mie : conScadenza.filter((t) => !giaSopra.has(t.oggetto.chiave)).sort(perScadenza);
  const dataOggi = oggi.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });

  return (
    <>
      <Intestazione
        sopra={`Ciao ${utente.nome.split(" ")[0]}, ${dataOggi}`}
        titolo={`Ecco a che punto è ${ws?.nome.replace(/ \(.*\)$/, "") ?? "il progetto"}`}
        descrizione={
          ultima
            ? `Indice aggiornato il ${new Date(ultima.ricevuta_il).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" })}`
            : "Il workspace non è ancora stato indicizzato."
        }
      />

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>Stato</CardTitle>
          <CardAction>
            <Legenda className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-5 px-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="grid grid-cols-1 content-start gap-x-8 gap-y-5 sm:grid-cols-2">
            {statoPerTipo.map((t) => (
              <StatoTipo key={t.tipo} nome={nomeTipo(t.tipo, true, etichette)} conteggio={t.conteggio} href={t.tipo === TIPO.task ? hrefWorkspace(id, "lavoro") : undefined} />
            ))}
          </div>
          <div className="grid grid-cols-1 divide-y border-t lg:border-t-0 lg:border-l lg:pl-6">
            <CifraRiga etichetta="Scadenze a 14 giorni" valore={imminenti.length} nota={scadute ? `${scadute} già scadute` : "nessuna scaduta"} tono={scadute ? "rosso" : "neutro"} />
            <CifraRiga etichetta="Blocchi" valore={blocchi.length} nota="task bloccate e bloccanti" tono="rosso" />
            <CifraRiga etichetta="Decisioni da prendere" valore={decisioniAperte.length} nota="aperte" href={hrefWorkspace(id, "decisioni")} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>In scadenza</CardTitle>
            <CardDescription>
              Le prossime due settimane, una colonna per giorno; a sinistra le scadute. Ogni quadretto è una task, colorata per stato.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5">
            <LineaScadenze scadute={linea.scadute.map((t) => infoQuadretto(id, t.oggetto, contesto))} perGiorno={linea.perGiorno.map((g) => g.map((t) => infoQuadretto(id, t.oggetto, contesto)))} oggi={oggi} />
            {imminenti.length ? (
              <ul className="grid grid-cols-1 border-t pt-2">{imminenti.slice(0, 6).map((t) => <RigaTask key={t.oggetto.chiave} ws={id} voce={t} />)}</ul>
            ) : (
              <Vuoto>Niente in scadenza nelle prossime due settimane.</Vuoto>
            )}
            {imminenti.length > 6 && <p className="text-xs text-muted-foreground">E altre {imminenti.length - 6} in scadenza: sono sui quadretti e nella lista delle task.</p>}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Chi ha cosa</CardTitle>
            <CardDescription>Task aperte per owner; una task di due persone conta per entrambe.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4">
            {carico.length ? <Carico righe={carico.slice(0, 10)} /> : <Vuoto>Nessuna task aperta.</Vuoto>}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {avanzamento.length > 0 && (
          <Card className="min-w-0 lg:col-span-2">
            <CardHeader>
              <CardTitle>Avanzamento</CardTitle>
              <CardDescription>Un quadretto per attività, nell'ordine del file. Passa sopra per il titolo, clicca per la scheda.</CardDescription>
            </CardHeader>
            <CardContent>
              <GrigliaFasi ws={id} gruppi={avanzamento} />
            </CardContent>
          </Card>
        )}

        <Card className={avanzamento.length > 0 ? "min-w-0" : "min-w-0 lg:col-span-3"}>
          <CardHeader>
            <CardTitle>Attività</CardTitle>
            <CardDescription>
              {recenti.length
                ? `${recenti.length} commit in ${GIORNI_ATTIVITA} giorni, ${ultimaSettimana} nell'ultima settimana. Per area dello schema.`
                : `Nessun commit negli ultimi ${GIORNI_ATTIVITA} giorni.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GraficoAttivita giorni={attivita.giorni} aree={attivita.aree} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{daIeri.length > 0 || recenti.length === 0 ? "Cosa è cambiato da ieri" : "Ultimi cambiamenti"}</CardTitle>
              <CardDescription>
                {daIeri.length > 0
                  ? `${daIeri.length} commit di ${new Set(daIeri.map((c) => c.autore)).size === 1 ? daIeri[0]!.autore : `${new Set(daIeri.map((c) => c.autore)).size} persone`}${aree.length ? ` · ${aree.map(([a, n]) => `${a} ${n}`).join(" · ")}` : ""}`
                  : recenti.length > 0
                    ? "Niente da ieri: ecco gli ultimi commit."
                    : "Dalla storia del repo, a ogni indicizzazione."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ListaCambiamenti ws={id} commit={cambiamenti.slice(0, 12)} documenti={documenti} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{mie.length > 0 ? "Le tue task" : "Altre task aperte"}</CardTitle>
              <CardDescription>
                {mie.length > 0
                  ? `Dove l'owner nomina ${utente.nome.split(" ")[0]}, per scadenza.`
                  : `${elencoTask.length} senza scadenza vicina: prima quelle in corso.`}
              </CardDescription>
              <CardAction>
                <Link href={hrefWorkspace(id, "lavoro")} className="text-sm font-medium text-primary hover:underline">Lavoro →</Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {elencoTask.length ? (
                <ul className="grid grid-cols-1">{elencoTask.slice(0, 12).map((t) => <RigaTask key={t.oggetto.chiave} ws={id} voce={t} />)}</ul>
              ) : (
                <Vuoto>Nessuna task aperta.</Vuoto>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Decisioni da prendere</CardTitle>
              <CardAction>
                <Link href={hrefWorkspace(id, "decisioni")} className="text-sm font-medium text-primary hover:underline">Tutte →</Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {decisioniAperte.length ? (
                <ul className="grid grid-cols-1">
                  {decisioniAperte.map((d) => (
                    <li key={d.chiave}>
                      <Link href={hrefOggetto(id, d.chiave)} className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-accent/60">
                        <IdOggetto id={d.id} className="mt-0.5" />
                        <span className="line-clamp-2 text-sm">{d.titolo}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vuoto>Nessuna decisione aperta.</Vuoto>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Cosa blocca</CardTitle>
            </CardHeader>
            <CardContent>
              {blocchi.length ? (
                <ul className="grid grid-cols-1">
                  {blocchi.map((b) => (
                    <li key={b.chiave}>
                      <Link href={hrefOggetto(id, b.chiave)} className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-accent/60">
                        <IconaTipo tipo={b.tipo} dimensione="sm" />
                        <IdOggetto id={b.id} className="mt-0.5" />
                        <span className="line-clamp-2 text-sm">{b.titolo}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vuoto>Niente di bloccato.</Vuoto>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
