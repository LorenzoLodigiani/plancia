import type { Lang } from "@plancia/core";

/** What the `plancia` command says, in every language it speaks (D22). Commands and options stay in English. */

const en = {
  plural: (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`,
  word: { item: ["item", "items"], time: ["time", "times"], file: ["file", "files"], source: ["source", "sources"], problem: ["problem", "problems"], note: ["note", "notes"], place: ["place", "places"], id: ["ID", "IDs"] } as Record<string, [string, string]>,
  unresolvedSuffix: "(unresolved)",
  nothingCites: "  nothing cites it",
  moreSources: (n: number) => `  … and ${n} more sources`,
  noSuchRef: (ref: string) => `${ref}: no item, document or cited ID with this name`,
  cited: (label: string, times: string, files: string) => `${label}: cited ${times} in ${files}`,
  citedNoItem: (ref: string) => `${ref} is cited but matches no item (closed and removed, mistyped, or of a type the schema does not declare).`,
  tokens: "tokens",
  headings: "Headings",
  itemsInside: "Items inside",
  citedBy: (sources: string) => `Cited by ${sources}:`,
  alsoIn: "also in",
  moreLines: (n: number) => `… (${n} more lines)`,
  cites: "Cites",
  citedIn: (times: string, files: string) => `Cited ${times} in ${files}:`,
  history: (n: number) => `History (${n} versions, oldest first):`,
  current: "current",
  thisOne: "this",
  brought: "brings",
  due: "due",
  owner: "owner",
  overdue: (d: number) => `${d}d overdue`,
  today: "today",
  inDays: (d: number) => `in ${d}d`,
  more: (n: number) => `  … and ${n} more`,
  inbox: (n: number) => `Notes for you in .plancia/inbox (${n}): do them or turn them into tasks, then delete the file`,
  dueWithin: (days: number, n: number, overdue: number) => `Due within ${days} days (${n}, ${overdue} overdue)`,
  blocked: (n: number) => `Blocked tasks and open blockers (${n})`,
  decisions: (n: number) => `Decisions to take (${n})`,
  inProgress: (n: number) => `In progress (${n})`,
  commits: (n: number) => `Commits since yesterday (${n})`,
  checkLine: (problems: string) => `Check: ${problems} to fix in the repo (plancia check)`,
  nothingToday: "Nothing due, blocked or to decide.",
  types: "Types",
  noType: (type: string, types: string) => `No items of type "${type}". Types: ${types}`,
  noMatch: (type: string) => `No ${type} matches.`,
  findHead: (count: string, filter: string | undefined, open: boolean) => `${count}${filter ? ` where ${filter}` : ""}${open ? ", open" : ""}`,
  columns: ["id", "status", "title", "where"],
  levels: { error: "ERROR", warning: "WARNING", info: "note" } as Record<string, string>,
  checkHead: (problems: string, notes: string, file: string | undefined, items: number, docs: number) => `${problems}, ${notes}${file ? ` in ${file}` : ""} · ${items} items, ${docs} documents`,
  moreCode: (n: number, code: string) => `  … and ${n} more ${code} (--all)`,
  noArea: "(no area)",
  mapHead: (project: string, docs: number, tokens: string) => `${project}: ${docs} documents, ~${tokens} tokens to read everything`,
  byArea: "By area",
  docs: "docs",
  items: "Items",
  heaviest: "Heaviest documents (cost in tokens · sources that cite it)",
  noStatus: "no status",
  goneEverywhere: (id: string, type: string, path: string) => `${id} (${type}) is no longer in ${path} nor anywhere else`,
  wentFrom: (id: string, type: string, before: string, after: string, movedTo?: string) => `${id} (${type}) went from "${before}" to "${after}"${movedTo ? ` (now in ${movedTo})` : ""}`,
  nothingElse: "; nothing else cites it.",
  citedOutside: (places: string, list: string, more: string) => `. It is cited in ${places} outside this file: ${list}${more}. Check whether they still hold.`,
  seeRadius: (n: number, id: string) => ` (+${n}, see: plancia radius ${id})`,
  unresolvedIds: (path: string, ids: string, one: boolean, list: string) => `${path} cites ${ids} that ${one ? "matches" : "match"} no item: ${list}. Closed and archived, mistyped, or missing from the schema.`,
  line: "line",
  at: "at",
  afterEdit: "Plancia, after this edit:",
  nothingForFile: "Nothing to report for this file.",
  noSchema: (root: string) => `No .plancia/schema.yaml in ${root}: this repo is not set up for Plancia.`,
  unknownCommand: (c: string) => `unknown command: ${c}`,
  usage: "usage",
  archiveTitle: (label: string) => `${label} · archive`,
  nothingToArchive: "Nothing to archive: no done item outside its archive.",
  toArchive: (n: string) => `To archive (${n}):`,
  archived: (n: string) => `Archived (${n}):`,
  writeHint: "plancia archive --write moves them.",
  emptied: (path: string, heading: string | undefined) => `${path} has nothing open left: rewrite its ${heading ? `"${heading}" section` : "status"} and its row in the index.`,
  help: `plancia: the repo as the indexer reads it, on the local files.

  plancia today [--owner <text>] [--days 14]   due, blocked, to decide; notes left for you
  plancia show <ID | path>                     an item or a document, with who cites it
  plancia radius <ID | path>                   everything that cites it, with file and line
  plancia find [<type>] [--where "field~text"] [--fields a,b] [--open]
  plancia check [--file <path>] [--all]        problems to fix in the repo (exit 1 if any)
  plancia map                                  the repo with the cost of every part
  plancia impact <path>                        what an edit to the file touches elsewhere
  plancia archive [--write] [--json]           done items to move to their type's archive; --write moves them
  plancia read                                 the index as JSON, for other tools

Options: --root <folder> (default: the git repo you are in), --schema <file>.
Language: PLANCIA_LANG=en|it, otherwise the language of the system.`,
};

export type Text = typeof en;

const it: Text = {
  plural: (n, one, many = one) => `${n} ${n === 1 ? one : many}`,
  word: { item: ["elemento", "elementi"], time: ["volta", "volte"], file: ["file", "file"], source: ["fonte", "fonti"], problem: ["problema", "problemi"], note: ["nota", "note"], place: ["punto", "punti"], id: ["ID", "ID"] },
  unresolvedSuffix: "(non risolto)",
  nothingCites: "  niente lo cita",
  moreSources: (n) => `  … e altre ${n} fonti`,
  noSuchRef: (ref) => `${ref}: nessun elemento, documento o ID citato con questo nome`,
  cited: (label, times, files) => `${label}: citato ${times} in ${files}`,
  citedNoItem: (ref) => `${ref} è citato ma non corrisponde a nessun elemento (chiuso e tolto, scritto male, o di un tipo che lo schema non dichiara).`,
  tokens: "token",
  headings: "Titoli",
  itemsInside: "Elementi dentro",
  citedBy: (sources) => `Citato da ${sources}:`,
  alsoIn: "anche in",
  moreLines: (n) => `… (altre ${n} righe)`,
  cites: "Cita",
  citedIn: (times, files) => `Citato ${times} in ${files}:`,
  history: (n) => `Storia (${n} versioni, dalla più vecchia):`,
  current: "attuale",
  thisOne: "questa",
  brought: "porta",
  due: "entro",
  owner: "responsabile",
  overdue: (d) => `scaduto da ${d}g`,
  today: "oggi",
  inDays: (d) => `tra ${d}g`,
  more: (n) => `  … e altri ${n}`,
  inbox: (n) => `Note per te in .plancia/inbox (${n}): falle o trasformale in attività, poi cancella il file`,
  dueWithin: (days, n, overdue) => `In scadenza entro ${days} giorni (${n}, ${overdue} scadute)`,
  blocked: (n) => `Attività bloccate e blocchi aperti (${n})`,
  decisions: (n) => `Decisioni da prendere (${n})`,
  inProgress: (n) => `In corso (${n})`,
  commits: (n) => `Commit da ieri (${n})`,
  checkLine: (problems) => `Controllo: ${problems} da sistemare nel repo (plancia check)`,
  nothingToday: "Niente in scadenza, bloccato o da decidere.",
  types: "Tipi",
  noType: (type, types) => `Nessun elemento di tipo "${type}". Tipi: ${types}`,
  noMatch: (type) => `Nessun ${type} corrisponde.`,
  findHead: (count, filter, open) => `${count}${filter ? ` dove ${filter}` : ""}${open ? ", aperti" : ""}`,
  columns: ["id", "stato", "titolo", "dove"],
  levels: { error: "ERRORE", warning: "AVVISO", info: "nota" },
  checkHead: (problems, notes, file, items, docs) => `${problems}, ${notes}${file ? ` in ${file}` : ""} · ${items} elementi, ${docs} documenti`,
  moreCode: (n, code) => `  … e altri ${n} ${code} (--all)`,
  noArea: "(nessuna area)",
  mapHead: (project, docs, tokens) => `${project}: ${docs} documenti, ~${tokens} token per leggere tutto`,
  byArea: "Per area",
  docs: "doc",
  items: "Elementi",
  heaviest: "Documenti più pesanti (costo in token · fonti che li citano)",
  noStatus: "nessuno stato",
  goneEverywhere: (id, type, path) => `${id} (${type}) non è più in ${path} né altrove`,
  wentFrom: (id, type, before, after, movedTo) => `${id} (${type}) è passato da "${before}" a "${after}"${movedTo ? ` (ora in ${movedTo})` : ""}`,
  nothingElse: "; nient'altro lo cita.",
  citedOutside: (places, list, more) => `. È citato in ${places} fuori da questo file: ${list}${more}. Controlla se reggono ancora.`,
  seeRadius: (n, id) => ` (+${n}, vedi: plancia radius ${id})`,
  unresolvedIds: (path, ids, one, list) => `${path} cita ${ids} che non ${one ? "corrisponde" : "corrispondono"} a nessun elemento: ${list}. Chiusi e archiviati, scritti male, o assenti dallo schema.`,
  line: "riga",
  at: "in",
  afterEdit: "Plancia, dopo questa modifica:",
  nothingForFile: "Niente da segnalare per questo file.",
  noSchema: (root) => `Nessun .plancia/schema.yaml in ${root}: questo repo non è configurato per Plancia.`,
  unknownCommand: (c) => `comando sconosciuto: ${c}`,
  usage: "uso",
  archiveTitle: (label) => `${label} · archivio`,
  nothingToArchive: "Niente da archiviare: nessun elemento fatto fuori dal suo archivio.",
  toArchive: (n) => `Da archiviare (${n}):`,
  archived: (n) => `Archiviati (${n}):`,
  writeHint: "plancia archive --write li sposta.",
  emptied: (path, heading) => `${path} non ha più niente di aperto: riscrivi ${heading ? `la sezione "${heading}"` : "lo stato"} e la sua riga nell'indice.`,
  help: `plancia: il repo come lo legge l'indicizzatore, sui file locali.

  plancia today [--owner <testo>] [--days 14]  scadenze, blocchi, decisioni; note lasciate per te
  plancia show <ID | percorso>                 un elemento o un documento, con chi lo cita
  plancia radius <ID | percorso>               tutto ciò che lo cita, con file e riga
  plancia find [<tipo>] [--where "campo~testo"] [--fields a,b] [--open]
  plancia check [--file <percorso>] [--all]    problemi da sistemare nel repo (esce con 1 se ce ne sono)
  plancia map                                  il repo con il costo di ogni parte
  plancia impact <percorso>                    cosa tocca altrove una modifica al file
  plancia archive [--write] [--json]           elementi fatti da spostare nell'archivio del loro tipo; --write li sposta
  plancia read                                 l'indice come JSON, per altri strumenti

Opzioni: --root <cartella> (di default: il repo git in cui sei), --schema <file>.
Lingua: PLANCIA_LANG=en|it, altrimenti la lingua del sistema.`,
};

export const TEXT: Record<Lang, Text> = { en, it };

/** "3 times", "1 file", "2 volte": a count with the word of its language. */
export function count(t: Text, n: number, word: keyof Text["word"] | string): string {
  const [one, many] = t.word[word] ?? [word, `${word}s`];
  return t.plural(n, one, many);
}
