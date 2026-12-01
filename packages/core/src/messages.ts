import type { Diagnostic, DiagnosticCode } from "./model.ts";

/**
 * The languages of what Plancia shows to people: the screens, the `plancia` command and its hook (D22).
 * Code, documents and the index stay in English; only the text on screen changes.
 * No Node imports here: the web app's client components use it too.
 */
export const LANGS = ["en", "it"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";

export const isLang = (v: unknown): v is Lang => typeof v === "string" && (LANGS as readonly string[]).includes(v);

/**
 * The language from a list of preferences, best first: a cookie value, an `Accept-Language` header
 * ("it-IT,it;q=0.9,en;q=0.8") or a locale ("it_IT.UTF-8"). The first one Plancia speaks wins.
 */
export function pickLang(...prefs: (string | null | undefined)[]): Lang {
  for (const pref of prefs) {
    if (!pref) continue;
    const ranked = pref
      .split(",")
      .map((part, i) => {
        const [tag = "", ...rest] = part.trim().split(";");
        const q = Number(/q=([\d.]+)/.exec(rest.join(";"))?.[1] ?? 1);
        return { lang: tag.trim().toLowerCase().split(/[-_.]/)[0], q: Number.isFinite(q) ? q : 0, i };
      })
      .filter((x) => x.q > 0)
      .sort((a, b) => b.q - a.q || a.i - b.i);
    const hit = ranked.find((x) => isLang(x.lang));
    if (hit) return hit.lang as Lang;
  }
  return DEFAULT_LANG;
}

/** The locale for dates and numbers. */
export const LOCALE: Record<Lang, string> = { en: "en-GB", it: "it-IT" };

type Params = Record<string, string | number>;
const n = (p: Params, k: string) => Number(p[k] ?? 0);

/** The text of every diagnostic, by code and language. The index stores the code, the params and the English text. */
const DIAGNOSTICS: Record<DiagnosticCode, Record<Lang, (p: Params) => string>> = {
  "empty-source": {
    en: (p) => `Type "${p.type}" finds no files in ${p.source}`,
    it: (p) => `Il tipo "${p.type}" non trova file in ${p.source}`,
  },
  "source-not-indexed": {
    en: (p) => `The files of type "${p.type}" are left out by index/exclude`,
    it: (p) => `I file del tipo "${p.type}" sono esclusi da index/exclude`,
  },
  "file-not-read": {
    en: (p) => `This file could not be read (${p.error}): it is indexed as a document without items. Fix the line that breaks it`,
    it: (p) => `Questo file non si è potuto leggere (${p.error}): è indicizzato come documento senza elementi. Correggi la riga che lo rompe`,
  },
  "invalid-yaml": {
    en: (p) => String(p.error),
    it: (p) => `YAML non leggibile: ${p.error}`,
  },
  "superseded-id": {
    en: (p) => `${p.id}: line ${p.line} is current, superseded lines ${p.lines}`,
    it: (p) => `${p.id}: vale la riga ${p.line}, superate le righe ${p.lines}`,
  },
  "same-id-same-date": {
    en: (p) => `${p.id} has another row dated ${p.date} (line ${p.line}) with another title: two items took the same ID. Give this one the next free ID; a change made the same day goes in the row itself`,
    it: (p) => `${p.id} ha un'altra riga del ${p.date} (riga ${p.line}) con un altro titolo: due elementi hanno preso lo stesso ID. Dai a questo il prossimo ID libero; una modifica dello stesso giorno va nella riga stessa`,
  },
  "closing-pending": {
    en: (p) => `${p.count} ${n(p, "count") === 1 ? "item closed" : "items closed"} in a parallel worktree (${p.ids}): already done in the index; on the main checkout plancia closing --write sets ${n(p, "count") === 1 ? "its status" : "their statuses"} and archives`,
    it: (p) => `${p.count} ${n(p, "count") === 1 ? "elemento chiuso" : "elementi chiusi"} in un worktree parallelo (${p.ids}): già fatti nell'indice; sul checkout principale plancia closing --write ne scrive lo stato e archivia`,
  },
  "closing-unknown": {
    en: (p) => `${p.id} is closed here but matches no item: fix the ID or remove the line`,
    it: (p) => `${p.id} è chiuso qui ma non corrisponde a nessun elemento: correggi l'ID o togli la riga`,
  },
  "duplicate-id": {
    en: (p) => `${p.id} appears as ${p.type} in more than one file`,
    it: (p) => `${p.id} compare come ${p.type} in più di un file`,
  },
  "item-without-id": {
    en: (p) => `${p.type}: ${p.without} items out of ${p.total} without ID`,
    it: (p) => `${p.type}: ${p.without} elementi su ${p.total} senza ID`,
  },
  "broken-link": {
    en: (p) => `${p.url} does not exist`,
    it: (p) => `${p.url} non esiste`,
  },
  "unresolved-citation": {
    en: (p) => `${p.id} is cited ${n(p, "count") === 1 ? "once" : `${p.count} times`}${n(p, "files") > 1 ? ` in ${p.files} files` : ""} but matches no item${n(p, "live") ? `: fix the ID, or strike it through (~~${p.id}~~) where it is gone on purpose` : ""}`,
    it: (p) => `${p.id} è citato ${n(p, "count") === 1 ? "una volta" : `${p.count} volte`}${n(p, "files") > 1 ? ` in ${p.files} file` : ""} ma non corrisponde a nessun elemento${n(p, "live") ? `: correggi l'ID, o barralo (~~${p.id}~~) dove non c'è più apposta` : ""}`,
  },
  "ambiguous-id": {
    en: (p) => `${p.id} matches more than one item (${p.where}); unresolved citations: ${p.unresolved}`,
    it: (p) => `${p.id} corrisponde a più di un elemento (${p.where}); citazioni non risolte: ${p.unresolved}`,
  },
  "registry-merged": {
    en: (p) => `${p.title}: one card for ${p.count} rows (${p.places})`,
    it: (p) => `${p.title}: una scheda per ${p.count} righe (${p.places})`,
  },
  "line-out-of-format": {
    en: (p) => `${p.count} ${n(p, "count") === 1 ? "line looks" : "lines look"} like ${p.type} but ${n(p, "count") === 1 ? "does" : "do"} not follow the schema's pattern, so the indexer does not see ${n(p, "count") === 1 ? "it" : "them"} (${n(p, "count") === 1 ? "line" : "lines"} ${p.lines})`,
    it: (p) => `${p.count} ${n(p, "count") === 1 ? "riga sembra" : "righe sembrano"} ${p.type} ma non ${n(p, "count") === 1 ? "segue" : "seguono"} il modello dello schema, e l'indicizzatore non ${n(p, "count") === 1 ? "la vede" : "le vede"} (${n(p, "count") === 1 ? "riga" : "righe"} ${p.lines})`,
  },
  "table-not-found": {
    en: (p) => `Type "${p.type}": no table${p.headings ? ` under ${p.headings}` : ""}${p.column ? ` with the column "${p.column}"` : ""} in ${p.files}, so its items are not read. A heading or a column has probably changed`,
    it: (p) => `Tipo "${p.type}": nessuna tabella${p.headings ? ` sotto ${p.headings}` : ""}${p.column ? ` con la colonna "${p.column}"` : ""} in ${p.files}, e i suoi elementi non vengono letti. Probabilmente è cambiato un titolo o una colonna`,
  },
  "done-outside-archive": {
    en: (p) => `${p.count} done ${n(p, "count") === 1 ? "item" : "items"} (${p.type}) ${n(p, "count") === 1 ? "is" : "are"} still here: ${p.items}. \`plancia archive --write\` moves ${n(p, "count") === 1 ? "it" : "them"} to ${p.archive}`,
    it: (p) => `${p.count} ${n(p, "count") === 1 ? "elemento fatto" : "elementi fatti"} (${p.type}) ${n(p, "count") === 1 ? "è" : "sono"} ancora qui: ${p.items}. \`plancia archive --write\` ${n(p, "count") === 1 ? "lo sposta" : "li sposta"} in ${p.archive}`,
  },
  "ids-outside-types": {
    en: (p) => `A table that no type reads starts ${p.count} rows with an ID: ${p.unknown} ${n(p, "nclashes") ? `match no item, and ${p.clashes} ${n(p, "nclashes") === 1 ? "is" : "are"} also another item, so citations meant for ${n(p, "nclashes") === 1 ? "that row lead" : "those rows lead"} there` : "match no item"}. Declare a type for this table, or give its IDs a prefix of their own`,
    it: (p) => `Una tabella che nessun tipo legge apre ${p.count} righe con un ID: ${p.unknown} ${n(p, "nclashes") ? `non corrispondono a nessun elemento, e ${p.clashes} ${n(p, "nclashes") === 1 ? "è" : "sono"} anche un altro elemento, quindi le citazioni pensate per ${n(p, "nclashes") === 1 ? "quella riga finiscono" : "quelle righe finiscono"} lì` : "non corrispondono a nessun elemento"}. Dichiara un tipo per questa tabella, o dai ai suoi ID un prefisso tutto loro`,
  },
  "rollup-stale": {
    en: () => "The rollup no longer says what the items say: plancia rollup --write rewrites it",
    it: () => "Il riepilogo non dice più quello che dicono gli elementi: plancia rollup --write lo riscrive",
  },
  "rollup-unknown-type": {
    en: (p) => `The rollup asks for the type ${p.type}, which the schema does not have (or is a document type)`,
    it: (p) => `Il riepilogo chiede il tipo ${p.type}, che lo schema non ha (o è un tipo documento)`,
  },
  "status-section-long": {
    en: (p) => `The "${p.heading}" section is ${p.kb} KB, over ${p.max} KB: rewrite it short (where it stands, what blocks, what comes next); the story goes in the log`,
    it: (p) => `La sezione "${p.heading}" pesa ${p.kb} KB, oltre ${p.max} KB: va riscritta in breve (dove siamo, cosa blocca, cosa viene dopo); la storia va nel log`,
  },
};

/** A diagnostic with its text: what the indexer stores, in English, with the params to say it again in another language. */
export function diagnostic(d: Omit<Diagnostic, "message" | "params"> & { params: Params }): Diagnostic {
  return { ...d, message: DIAGNOSTICS[d.code].en(d.params) };
}

/** The text of a diagnostic in a language. An index written before the params existed keeps its English text. */
export function diagnosticText(d: Pick<Diagnostic, "code" | "message" | "params">, lang: Lang): string {
  const say = (DIAGNOSTICS as Partial<typeof DIAGNOSTICS>)[d.code]?.[lang];
  return say && d.params ? say(d.params) : d.message;
}
