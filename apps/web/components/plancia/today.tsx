import Link from "next/link";
import type { Legame, Oggetto } from "@plancia/core";
import type { Etichette } from "@/lib/dati";
import { cn } from "@/lib/utils";
import { categoria, CATEGORIE, COLORE_CATEGORIA, FUORI_INDICE, NOME_CATEGORIA, type Conteggio, type GiornoAttivita } from "@/lib/oggi";
import { hrefDocumento, hrefOggetto } from "@/lib/percorsi";
import { testoSemplice } from "@/lib/vista";
import { GruppoQuadretti, Quadretto, type InfoQuadretto } from "./quadretti";
import { nomeTipo } from "./tipo";

/** Viste visuali di Oggi e della Roadmap: barre di stato, quadretti, linea delle scadenze, attività, carico. */

const etichetta = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

/** Il titolo di un file di fasi senza lo stato in coda: "Fase 0 · Fondamenta — 🟡" → "Fase 0 · Fondamenta". */
export const senzaStatoInCoda = (titolo: string) => titolo.replace(/\s*[—–-]\s*[\p{Extended_Pictographic}⬜✅⛔️]+\s*$/u, "");

/** Quello che la scheda di un quadretto mostra, calcolato sul server. */
export function infoQuadretto(
  ws: string,
  o: Oggetto,
  { etichette, titoliDoc, sottoVoci }: { etichette?: Etichette; titoliDoc: Map<string, string>; sottoVoci?: Map<string, number> },
): InfoQuadretto {
  return {
    chiave: o.chiave,
    href: hrefOggetto(ws, o.chiave),
    id: o.id,
    titolo: testoSemplice(o.titolo),
    stato: o.stato,
    categoria: categoria(o.stato),
    tipo: nomeTipo(o.tipo, false, etichette),
    sezione: o.sezione ?? null,
    documento: senzaStatoInCoda(titoliDoc.get(o.percorso) ?? o.percorso),
    owner: typeof o.campi.owner === "string" ? o.campi.owner : undefined,
    entro: typeof o.campi.entro === "string" ? o.campi.entro : undefined,
    sottoVoci: sottoVoci?.get(o.chiave),
  };
}

/** Quante sotto-voci (legami `contiene` tra oggetti) ha ogni oggetto. */
export function contaSottoVoci(legami: Legame[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of legami) if (l.tipo === "contiene" && !l.da.startsWith("doc:")) m.set(l.da, (m.get(l.da) ?? 0) + 1);
  return m;
}

/** Una barra divisa per categoria, larga quanto il totale (o quanto `scala`, per confrontare più barre). */
export function BarraSegmenti({ conteggio, scala, className }: { conteggio: Conteggio; scala?: number; className?: string }) {
  const base = scala ?? conteggio.totale;
  return (
    <div className={cn("flex h-2 overflow-hidden rounded-[2px] bg-zinc-100", className)} role="img" aria-label={CATEGORIE.map((c) => `${conteggio[c]} ${NOME_CATEGORIA[c]}`).join(", ")}>
      {base > 0 &&
        CATEGORIE.map((c) =>
          conteggio[c] > 0 ? (
            <span key={c} className={cn("h-full border-r border-card last:border-r-0", COLORE_CATEGORIA[c])} style={{ width: `${(conteggio[c] / base) * 100}%` }} title={`${conteggio[c]} ${NOME_CATEGORIA[c]}`} />
          ) : null,
        )}
    </div>
  );
}

export function Legenda({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {CATEGORIE.map((c) => (
        <span key={c} className={cn(etichetta, "flex items-center gap-1.5")}>
          <span className={cn("size-2 rounded-[1px]", COLORE_CATEGORIA[c])} aria-hidden />
          {NOME_CATEGORIA[c]}
        </span>
      ))}
    </div>
  );
}

const TONO_CIFRA: Partial<Record<keyof Conteggio, string>> = {
  fatta: "text-emerald-600",
  inCorso: "text-amber-600",
  bloccata: "text-rose-600",
};

/** Stato di un tipo: nome, percentuale fatta, barra e numeri per categoria. Compatto. */
export function StatoTipo({ nome, conteggio, href }: { nome: string; conteggio: Conteggio; href?: string }) {
  const pct = conteggio.totale ? Math.round((conteggio.fatta / conteggio.totale) * 100) : 0;
  const titolo = <span className={etichetta}>{nome}</span>;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <div className="flex items-baseline justify-between gap-3">
        {href ? <Link href={href} className="hover:underline">{titolo}</Link> : titolo}
        <span className="text-xs text-muted-foreground tabular-nums">
          <span className="text-lg font-semibold tracking-tight text-foreground">{pct}%</span> di {conteggio.totale}
        </span>
      </div>
      <BarraSegmenti conteggio={conteggio} className="h-2.5" />
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
        {CATEGORIE.map((c) => (
          <span key={c}>
            <span className={cn("font-medium text-foreground", conteggio[c] > 0 && TONO_CIFRA[c])}>{conteggio[c]}</span> {NOME_CATEGORIA[c]}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Un numero in una riga compatta: etichetta, cifra, nota. Per la colonna destra della card Stato. */
export function CifraRiga({ etichetta: nome, valore, nota, tono, href }: { etichetta: string; valore: number; nota?: string; tono?: "rosso" | "neutro"; href?: string }) {
  const corpo = (
    <>
      <span className="min-w-0">
        <span className={cn(etichetta, "block truncate")}>{nome}</span>
        {nota && <span className="block truncate text-xs text-muted-foreground">{nota}</span>}
      </span>
      <span className={cn("text-2xl font-semibold tracking-tight tabular-nums", tono === "rosso" && valore > 0 && "text-rose-600")}>{valore}</span>
    </>
  );
  const classi = "flex items-center justify-between gap-3 py-2.5";
  return href ? (
    <Link href={href} className={cn(classi, "-mx-2 rounded-sm px-2 hover:bg-accent")}>
      {corpo}
    </Link>
  ) : (
    <div className={classi}>{corpo}</div>
  );
}

/** Un file di fasi per riga: un quadretto per attività, nell'ordine del file. */
export function GrigliaFasi({ ws, gruppi }: { ws: string; gruppi: { percorso: string; titolo: string; quadretti: InfoQuadretto[]; conteggio: Conteggio }[] }) {
  return (
    <GruppoQuadretti>
      <ul className="grid grid-cols-1 gap-4">
        {gruppi.map((g) => (
          <li key={g.percorso} className="grid min-w-0 grid-cols-1 gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={hrefDocumento(ws, g.percorso)} className="truncate text-sm font-medium hover:underline">{g.titolo}</Link>
              <span className="shrink-0 font-mono text-[0.7rem] text-muted-foreground tabular-nums">
                {g.conteggio.bloccata > 0 && <span className="text-rose-600">{g.conteggio.bloccata} bloccate · </span>}
                {g.conteggio.fatta}/{g.conteggio.totale}
              </span>
            </div>
            <div className="flex flex-wrap gap-[3px]">
              {g.quadretti.map((q) => <Quadretto key={q.chiave} info={q} />)}
            </div>
          </li>
        ))}
      </ul>
    </GruppoQuadretti>
  );
}

const MASSIMO_PILA = 5;

function Pila({ voci, scadute }: { voci: InfoQuadretto[]; scadute?: boolean }) {
  return (
    <div className="flex flex-col-reverse items-center gap-[3px]">
      {voci.slice(0, MASSIMO_PILA).map((q) => (
        <Quadretto key={q.chiave} info={q} className={cn("size-3.5", scadute && "ring-1 ring-rose-500 ring-offset-1 ring-offset-card")} />
      ))}
      {voci.length > MASSIMO_PILA && <span className="font-mono text-[0.6rem] leading-none text-muted-foreground">+{voci.length - MASSIMO_PILA}</span>}
    </div>
  );
}

/** Le prossime due settimane: una colonna per giorno, le task come quadretti, le scadute a sinistra. */
export function LineaScadenze({ scadute, perGiorno, oggi }: { scadute: InfoQuadretto[]; perGiorno: InfoQuadretto[][]; oggi: Date }) {
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", ...o });
  const altezza = { minHeight: `${MASSIMO_PILA * 1.1}rem` };
  return (
    <GruppoQuadretti>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="grid grid-rows-[1fr_auto] gap-1.5 border-r border-dashed pr-2">
          <div className="flex items-end justify-center" style={altezza}>
            <Pila voci={scadute} scadute />
          </div>
          <div className="text-center font-mono text-[0.6rem] text-rose-600 uppercase">scad.</div>
        </div>
        <div className="grid gap-x-px" style={{ gridTemplateColumns: `repeat(${perGiorno.length}, minmax(0, 1fr))` }}>
          {perGiorno.map((voci, g) => {
            const d = new Date(oggi.getTime() + g * 86_400_000);
            const festivo = ["Sat", "Sun"].includes(d.toLocaleDateString("en-US", { timeZone: "Europe/Rome", weekday: "short" }));
            return (
              <div key={g} className={cn("grid grid-rows-[1fr_auto] gap-1.5", festivo && "bg-zinc-50")}>
                <div className={cn("flex items-end justify-center border-b pb-1", g === 0 && "border-b-2 border-b-zinc-900")} style={altezza}>
                  <Pila voci={voci} />
                </div>
                <div className={cn("text-center font-mono text-[0.6rem] leading-tight text-muted-foreground tabular-nums", g === 0 && "font-semibold text-foreground")}>
                  <div>{g === 0 ? "oggi" : fmt(d, { weekday: "narrow" })}</div>
                  <div>{fmt(d, { day: "numeric" })}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </GruppoQuadretti>
  );
}

const COLORI_AREA = ["bg-zinc-800", "bg-sky-600", "bg-zinc-400", "bg-sky-300", "bg-zinc-600", "bg-teal-500"];
export const coloreArea = (aree: string[], area: string) => (area === FUORI_INDICE ? "bg-zinc-200" : COLORI_AREA[aree.filter((a) => a !== FUORI_INDICE).indexOf(area) % COLORI_AREA.length]!);

/** Commit per giorno, impilati per area. */
export function GraficoAttivita({ giorni, aree }: { giorni: GiornoAttivita[]; aree: string[] }) {
  const massimo = Math.max(1, ...giorni.map((g) => g.totale));
  const fmt = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex h-28 items-end gap-[2px] border-b">
        {giorni.map((g) => (
          <div
            key={g.giorno}
            className="flex h-full min-w-0 flex-1 flex-col-reverse"
            title={`${fmt(g.giorno)}: ${g.totale} commit${aree.filter((a) => g.perArea[a]).map((a) => `\n${a} ${g.perArea[a]}`).join("")}`}
          >
            {aree.map((a) =>
              g.perArea[a] ? <span key={a} className={cn("w-full border-t border-card", coloreArea(aree, a))} style={{ height: `${(g.perArea[a]! / massimo) * 100}%` }} /> : null,
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between font-mono text-[0.6rem] text-muted-foreground tabular-nums">
        <span>{fmt(giorni[0]!.giorno)}</span>
        <span>{fmt(giorni[Math.floor(giorni.length / 2)]!.giorno)}</span>
        <span>oggi</span>
      </div>
      {aree.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {aree.map((a) => (
            <span key={a} className={cn(etichetta, "flex items-center gap-1.5")}>
              <span className={cn("size-2 rounded-[1px]", coloreArea(aree, a))} aria-hidden />
              {a}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Una riga per persona: le sue task aperte, barra in scala con la persona più carica. */
export function Carico({ righe }: { righe: { persona: string; conteggio: Conteggio }[] }) {
  const massimo = Math.max(1, ...righe.map((r) => r.conteggio.totale));
  return (
    <ul className="grid grid-cols-1 gap-3">
      {righe.map((r) => (
        <li key={r.persona} className="grid min-w-0 grid-cols-[minmax(0,7rem)_minmax(0,1fr)_2rem] items-center gap-3">
          <span className="truncate text-sm" title={r.persona}>{r.persona}</span>
          <BarraSegmenti conteggio={r.conteggio} scala={massimo} />
          <span className="text-right text-xs text-muted-foreground tabular-nums">{r.conteggio.totale}</span>
        </li>
      ))}
    </ul>
  );
}
