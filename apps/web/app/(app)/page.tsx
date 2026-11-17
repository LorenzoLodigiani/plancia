import Link from "next/link";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { BarraSegmenti, CifraRiga, Legenda } from "@/components/plancia/oggi";
import { BadgeStato, IdOggetto } from "@/components/plancia/stato";
import { PaginaSemplice } from "@/components/plancia/testata-semplice";
import { fonte, ultimaDi } from "@/lib/dati";
import { daGuardare, fermo, GIORNI_FERMO, perCategoria, rigaProgetto, SENZA_CATEGORIA, totali, type Progetto, type RigaProgetto, type VoceDaGuardare } from "@/lib/panoramica";
import { hrefOggetto, hrefWorkspace } from "@/lib/percorsi";
import { richiediSessione } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { etichettaGiorni, giorniFa } from "@/lib/vista";

export const metadata = { title: "Progetti · Plancia" };

const GIORNI_COMMIT = 30;
const etichetta = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

/** Il nome senza la nota tra parentesi in coda ("Officina (anteprima)" → "Officina"). */
const nomeBreve = (nome: string) => nome.replace(/ \(.*\)$/, "");

/** Un numero piccolo con etichetta, acceso solo se serve. */
function Spia({ valore, nome, tono }: { valore: number; nome: string; tono: "rosso" | "ambra" | "neutro" }) {
  const acceso = valore > 0 && tono !== "neutro";
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm px-1.5 font-mono text-[0.68rem] whitespace-nowrap ring-1 ring-inset tabular-nums",
        !acceso && "text-muted-foreground ring-border",
        acceso && tono === "rosso" && "text-rose-700 ring-rose-200",
        acceso && tono === "ambra" && "text-amber-800 ring-amber-200",
      )}
    >
      <span className={cn("font-semibold", valore > 0 && "text-foreground", acceso && "text-inherit")}>{valore}</span>
      {nome}
    </span>
  );
}

function CardProgetto({ r, oggi }: { r: RigaProgetto; oggi: Date }) {
  const pct = r.task.totale ? Math.round((r.task.fatta / r.task.totale) * 100) : null;
  const altro = r.task.totale === 0 ? r.altri[0] : undefined;
  const conteggio = altro?.conteggio ?? r.task;
  const attivita = !r.indicizzato
    ? "non ancora indicizzato"
    : r.ultimoCommit
      ? `ultimo commit ${giorniFa(r.ultimoCommit, oggi)} · ${r.commitSettimana} in 7 giorni`
      : `nessun commit in ${GIORNI_COMMIT} giorni`;
  return (
    <Link href={hrefWorkspace(r.ws.id)} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full gap-4 py-4 transition-colors group-hover:bg-accent/40">
        <CardHeader className="px-4">
          <CardTitle className="truncate">{nomeBreve(r.ws.nome)}</CardTitle>
          <CardDescription className="truncate font-mono text-xs">{r.ws.repo}</CardDescription>
          {fermo(r, oggi) && r.indicizzato && (
            <CardAction>
              <span className={cn(etichetta, "rounded-sm px-1.5 py-0.5 ring-1 ring-border ring-inset")}>fermo</span>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 px-4">
          {r.senzaSintesi ? (
            <p className="text-xs text-muted-foreground">I numeri arrivano alla prossima indicizzazione (un push sul repo).</p>
          ) : conteggio.totale > 0 ? (
            <div className="grid grid-cols-1 gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className={etichetta}>{altro ? altro.tipo : "task"}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  <span className="text-base font-semibold text-foreground">{pct ?? Math.round((conteggio.fatta / conteggio.totale) * 100)}%</span> di {conteggio.totale}
                </span>
              </div>
              <BarraSegmenti conteggio={conteggio} className="h-2" />
            </div>
          ) : (
            r.indicizzato && <p className="text-xs text-muted-foreground">Niente con uno stato, per ora.</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <Spia valore={r.blocchi} nome="blocchi" tono="rosso" />
            <Spia valore={r.scadute} nome="scadute" tono="rosso" />
            <Spia valore={r.imminenti} nome="in 14 gg" tono="ambra" />
            <Spia valore={r.decisioni} nome="decisioni" tono="neutro" />
          </div>
          <p className="truncate text-xs text-muted-foreground">{attivita}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function RigaDaGuardare({ v }: { v: VoceDaGuardare }) {
  const tono = v.giorni !== null && v.giorni < 0 ? "text-rose-600" : "text-amber-700";
  return (
    <li>
      <Link href={hrefOggetto(v.ws.id, v.voce.chiave)} className="-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <IdOggetto id={v.voce.id} />
            <span className="truncate text-sm">{v.voce.titolo}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {nomeBreve(v.ws.nome)}
            {v.voce.owner ? ` · ${v.voce.owner}` : ""}
          </span>
        </span>
        {v.bloccata ? (
          <BadgeStato stato={v.voce.stato && /bloccat/i.test(v.voce.stato) ? v.voce.stato : "bloccato"} />
        ) : (
          v.giorni !== null && <span className={cn("shrink-0 text-xs font-medium tabular-nums", tono)}>{etichettaGiorni(v.giorni)}</span>
        )}
      </Link>
    </li>
  );
}

export default async function Panoramica({ searchParams }: { searchParams: Promise<{ categoria?: string }> }) {
  const { utente } = await richiediSessione();
  const sp = await searchParams;
  const f = await fonte();
  const oggi = new Date();
  const lista = await f.workspaces();
  const progetti: Progetto[] = await Promise.all(
    lista.map(async (ws) => {
      const [ultima, commit] = await Promise.all([ultimaDi(ws.id), f.commit(ws.id, new Date(oggi.getTime() - GIORNI_COMMIT * 86_400_000))]);
      return { ws, ultima, commit };
    }),
  );

  const tutte = progetti.map((p) => rigaProgetto(p, oggi));
  const gruppi = perCategoria(tutte);
  const scelta = sp.categoria && gruppi.some(([c]) => c === sp.categoria) ? sp.categoria : null;
  const nellaScelta = (categoria: string | null) => !scelta || (categoria ?? SENZA_CATEGORIA) === scelta;
  const righe = tutte.filter((r) => nellaScelta(r.categoria));
  const visibili = gruppi.filter(([c]) => !scelta || c === scelta);
  const t = totali(righe, oggi);
  const voci = daGuardare(progetti.filter((p) => nellaScelta(p.ultima?.categoria ?? null)), oggi);
  const dataOggi = oggi.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });

  if (lista.length === 0) {
    return (
      <PaginaSemplice>
        <h1 className="text-2xl font-semibold tracking-tight">Progetti</h1>
        <Card>
          <CardHeader>
            <CardTitle>Nessun progetto, per ora</CardTitle>
            <CardDescription>
              {utente.amministratore ? (
                <>
                  Crealo con lo script di amministrazione:{" "}
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">npm run admin -w @plancia/web -- crea-workspace &lt;nome&gt; &lt;owner/repo&gt;</code>
                  , poi <code className="rounded bg-muted px-1 py-0.5 text-xs">dai-accesso</code>.
                </>
              ) : (
                "Chiedi all'amministratore di darti accesso a un progetto."
              )}
            </CardDescription>
          </CardHeader>
        </Card>
      </PaginaSemplice>
    );
  }

  const filtro = (nome: string, valore: string | null) => (
    <Link
      key={nome}
      href={valore ? `/?categoria=${encodeURIComponent(valore)}` : "/"}
      className={cn(
        "inline-flex h-7 items-center rounded-sm border px-2.5 font-mono text-[0.7rem] tracking-wider uppercase",
        scelta === valore ? "border-foreground bg-foreground text-background" : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {nome}
    </Link>
  );

  return (
    <PaginaSemplice larga>
      <Intestazione
        sopra={`Ciao ${utente.nome.split(" ")[0]}, ${dataOggi}`}
        titolo={righe.length === 1 ? "Il tuo progetto" : `I tuoi ${righe.length} progetti`}
        descrizione="Dove sono, cosa blocca e cosa scade, per tutti i progetti insieme. Clicca un progetto per entrare."
      />

      {gruppi.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {filtro("tutti", null)}
          {gruppi.map(([c]) => filtro(c, c))}
        </div>
      )}

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>Insieme</CardTitle>
          <CardAction>
            <Legenda className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-4 px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="grid grid-cols-1 content-start gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className={etichetta}>Task di tutti i progetti</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                <span className="text-lg font-semibold tracking-tight text-foreground">{t.task.totale ? Math.round((t.task.fatta / t.task.totale) * 100) : 0}%</span> di {t.task.totale}
              </span>
            </div>
            <BarraSegmenti conteggio={t.task} className="h-2.5" />
            <p className="text-xs text-muted-foreground tabular-nums">
              {t.task.totale - t.task.fatta} aperte · {t.task.inCorso} in corso
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 border-t sm:grid-cols-3 lg:border-t-0 lg:border-l lg:pl-6">
            <CifraRiga etichetta="Blocchi" valore={t.blocchi} nota="bloccate e bloccanti" tono="rosso" />
            <CifraRiga etichetta="Scadute" valore={t.scadute} nota="task aperte" tono="rosso" />
            <CifraRiga etichetta="In 14 giorni" valore={t.imminenti} nota="in scadenza" />
            <CifraRiga etichetta="Decisioni" valore={t.decisioni} nota="da prendere" />
            <CifraRiga etichetta="Fermi" valore={t.fermi} nota={`senza commit da ${GIORNI_FERMO} giorni`} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6 lg:col-span-2">
          {visibili.map(([categoria, lista]) => (
            <section key={categoria} className="grid grid-cols-1 gap-3">
              {gruppi.length > 1 && <h2 className={etichetta}>{categoria} · {lista.length}</h2>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {lista.map((r) => <CardProgetto key={r.ws.id} r={r} oggi={oggi} />)}
              </div>
            </section>
          ))}
        </div>

        <Card className="min-w-0 content-start">
          <CardHeader>
            <CardTitle>Da guardare</CardTitle>
            <CardDescription>Prima cosa blocca, poi le scadenze delle prossime due settimane, già passate comprese.</CardDescription>
          </CardHeader>
          <CardContent>
            {voci.length ? (
              <ul className="grid grid-cols-1">{voci.slice(0, 20).map((v) => <RigaDaGuardare key={`${v.ws.id}|${v.voce.chiave}`} v={v} />)}</ul>
            ) : (
              <Vuoto>Niente bloccato e niente in scadenza.</Vuoto>
            )}
            {voci.length > 20 && <p className="mt-3 text-xs text-muted-foreground">E altre {voci.length - 20}: le trovi nell&apos;Oggi di ogni progetto.</p>}
          </CardContent>
        </Card>
      </div>
    </PaginaSemplice>
  );
}
