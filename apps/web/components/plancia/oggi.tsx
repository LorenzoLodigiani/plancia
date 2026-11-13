import Link from "next/link";
import type { Oggetto } from "@plancia/core";
import { cn } from "@/lib/utils";
import { categoria, CATEGORIE, FUORI_INDICE, type Categoria, type Conteggio, type GiornoAttivita } from "@/lib/oggi";
import { hrefDocumento, hrefOggetto } from "@/lib/percorsi";

/** Viste visuali di Oggi: barre di stato, quadretti, linea delle scadenze, attività, carico. Solo HTML e CSS. */

export const COLORE_CATEGORIA: Record<Categoria, string> = {
  fatta: "bg-zinc-700",
  inCorso: "bg-primary",
  bloccata: "bg-rose-500",
  daFare: "bg-zinc-200",
};

export const NOME_CATEGORIA: Record<Categoria, string> = {
  fatta: "fatte",
  inCorso: "in corso",
  bloccata: "bloccate",
  daFare: "da fare",
};

const etichetta = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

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
    <div className={cn("flex flex-wrap gap-x-4 gap-y-1", className)}>
      {CATEGORIE.map((c) => (
        <span key={c} className={cn(etichetta, "flex items-center gap-1.5")}>
          <span className={cn("size-2 rounded-[1px]", COLORE_CATEGORIA[c])} aria-hidden />
          {NOME_CATEGORIA[c]}
        </span>
      ))}
    </div>
  );
}

/** Stato di un tipo: nome, percentuale fatta in grande, barra e numeri per categoria. */
export function StatoTipo({ nome, conteggio, href }: { nome: string; conteggio: Conteggio; href?: string }) {
  const pct = conteggio.totale ? Math.round((conteggio.fatta / conteggio.totale) * 100) : 0;
  const titolo = <span className={etichetta}>{nome}</span>;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        {href ? <Link href={href} className="hover:text-primary [&>span]:hover:text-primary">{titolo}</Link> : titolo}
        <span className="text-xs text-muted-foreground tabular-nums">{conteggio.totale} in tutto</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{pct}%</span>
        <span className="text-xs text-muted-foreground">fatto</span>
      </div>
      <BarraSegmenti conteggio={conteggio} className="h-2.5" />
      <div className="grid grid-cols-4 gap-2">
        {CATEGORIE.map((c) => (
          <div key={c} className="min-w-0">
            <div className={cn("text-sm font-medium tabular-nums", c === "bloccata" && conteggio[c] > 0 && "text-rose-600", c === "inCorso" && conteggio[c] > 0 && "text-primary")}>{conteggio[c]}</div>
            <div className="truncate text-[0.7rem] text-muted-foreground">{NOME_CATEGORIA[c]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Un oggetto come quadretto colorato per stato, che porta alla sua scheda. */
function Quadretto({ ws, oggetto, className }: { ws: string; oggetto: Oggetto; className?: string }) {
  return (
    <Link
      href={hrefOggetto(ws, oggetto.chiave)}
      title={`${oggetto.id ? `${oggetto.id} · ` : ""}${oggetto.titolo}${oggetto.stato ? ` — ${oggetto.stato}` : ""}`}
      className={cn("block size-3 rounded-[2px] ring-offset-1 ring-offset-card hover:ring-2 hover:ring-primary/60", COLORE_CATEGORIA[categoria(oggetto.stato)], className)}
    />
  );
}

/** Un file di fasi per riga: un quadretto per attività, nell'ordine del file. */
export function GrigliaFasi({ ws, gruppi }: { ws: string; gruppi: { percorso: string; titolo: string; oggetti: Oggetto[]; conteggio: Conteggio }[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4">
      {gruppi.map((g) => (
        <li key={g.percorso} className="grid min-w-0 grid-cols-1 gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <Link href={hrefDocumento(ws, g.percorso)} className="truncate text-sm font-medium hover:text-primary">{g.titolo}</Link>
            <span className="shrink-0 font-mono text-[0.7rem] text-muted-foreground tabular-nums">
              {g.conteggio.bloccata > 0 && <span className="text-rose-600">{g.conteggio.bloccata} bloccate · </span>}
              {g.conteggio.fatta}/{g.conteggio.totale}
            </span>
          </div>
          <div className="flex flex-wrap gap-[3px]">
            {g.oggetti.map((o) => <Quadretto key={o.chiave} ws={ws} oggetto={o} />)}
          </div>
        </li>
      ))}
    </ul>
  );
}

const MASSIMO_PILA = 5;

function Pila({ ws, voci, scadute }: { ws: string; voci: { oggetto: Oggetto }[]; scadute?: boolean }) {
  const visibili = voci.slice(0, MASSIMO_PILA);
  return (
    <div className="flex flex-col-reverse items-center gap-[3px]">
      {visibili.map((v) => (
        <Quadretto key={v.oggetto.chiave} ws={ws} oggetto={v.oggetto} className={cn("size-3.5", scadute && "outline outline-1 outline-offset-1 outline-rose-500")} />
      ))}
      {voci.length > MASSIMO_PILA && <span className="font-mono text-[0.6rem] leading-none text-muted-foreground">+{voci.length - MASSIMO_PILA}</span>}
    </div>
  );
}

/** Le prossime due settimane: una colonna per giorno, le task come quadretti, le scadute a sinistra. */
export function LineaScadenze<T extends { oggetto: Oggetto }>({ ws, scadute, perGiorno, oggi }: { ws: string; scadute: T[]; perGiorno: T[][]; oggi: Date }) {
  const giorno = (g: number) => new Date(oggi.getTime() + g * 86_400_000);
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", ...o });
  const altezza = MASSIMO_PILA;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
      <div className="grid grid-rows-[1fr_auto] gap-1.5 border-r border-dashed pr-2">
        <div className="flex items-end justify-center" style={{ minHeight: `${altezza * 1.1}rem` }}>
          <Pila ws={ws} voci={scadute} scadute />
        </div>
        <div className="text-center font-mono text-[0.6rem] text-rose-600 uppercase">scad.</div>
      </div>
      <div className="grid gap-x-px" style={{ gridTemplateColumns: `repeat(${perGiorno.length}, minmax(0, 1fr))` }}>
        {perGiorno.map((voci, g) => {
          const d = giorno(g);
          const festivo = ["Sat", "Sun"].includes(d.toLocaleDateString("en-US", { timeZone: "Europe/Rome", weekday: "short" }));
          return (
            <div key={g} className={cn("grid grid-rows-[1fr_auto] gap-1.5", festivo && "bg-zinc-50")}>
              <div className={cn("flex items-end justify-center border-b pb-1", g === 0 && "border-b-primary")} style={{ minHeight: `${altezza * 1.1}rem` }}>
                <Pila ws={ws} voci={voci} />
              </div>
              <div className={cn("text-center font-mono text-[0.6rem] leading-tight text-muted-foreground tabular-nums", g === 0 && "font-semibold text-primary")}>
                <div>{g === 0 ? "oggi" : fmt(d, { weekday: "narrow" })}</div>
                <div>{fmt(d, { day: "numeric" })}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const COLORI_AREA = ["bg-zinc-700", "bg-primary", "bg-zinc-400", "bg-violet-300", "bg-zinc-500", "bg-violet-500"];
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
