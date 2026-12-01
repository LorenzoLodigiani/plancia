import { MIRROR_STALE_DAYS as MIRROR_DAYS, type Lang } from "@plancia/core";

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
  yesterday: "yesterday",
  onDay: (day: string) => `on ${day}`,
  changeNew: "new",
  changeRemoved: "removed",
  changeEdited: "edited",
  notPulled: "not pulled yet",
  changedByOthers: (n: number) => `Changed by others since yesterday (${n})`,
  othersChanged: (item: string, cited: string, when: string, author: string, what: string, pulled: boolean) =>
    `${item} cites ${cited}, changed ${when} by ${author} (${what})${pulled ? "" : ", not pulled yet: git pull first"}. Check that ${item} still holds before you commit.`,
  inDays: (d: number) => `in ${d}d`,
  more: (n: number) => `  … and ${n} more`,
  inbox: (n: number) => `Notes for you in .plancia/inbox (${n}): do them or turn them into tasks, then delete the file`,
  staleMirrors: (n: number) => `Mirrors not refreshed for ${MIRROR_DAYS} days or more (${n}): refresh them from their tool (plancia mirror <tool>)`,
  mirrorAge: (tool: string, refreshed: string, days: number) => `  ${tool.padEnd(10)} refreshed ${refreshed}, ${days} days ago`,
  mirrorUsage: "plancia mirror [<tool> [--write] [--scope <text>] [--json] < records.json]",
  mirrorNone: "No mirrors in .plancia/mirror/. To make one: read the tool through its MCP server, then plancia mirror <tool> --write < records.json (see /docs/mirrors/).",
  mirrorList: (n: number) => `Mirrors in .plancia/mirror/ (${n})`,
  mirrorRow: (tool: string, refreshed: string, items: number, pages: number, scope: string | undefined) => `  ${tool.padEnd(10)} ${refreshed}  ${items} ${items === 1 ? "item" : "items"}${pages ? `, ${pages} ${pages === 1 ? "page" : "pages"}` : ""}${scope ? `  · ${scope}` : ""}`,
  mirrorBadJson: (e: string) => `The records on stdin are not JSON: ${e}`,
  mirrorInvalid: (n: number) => `Nothing written: ${n} ${n === 1 ? "record" : "records"} to fix first`,
  mirrorHead: (tool: string, write: boolean) => (write ? `Mirror of ${tool} refreshed:` : `Mirror of ${tool}, what would change (--write to apply):`),
  mirrorCounts: (written: number, removed: number, kept: number, unchanged: number) =>
    `  ${written} written, ${removed} removed, ${kept} kept because the repo cites ${kept === 1 ? "it" : "them"}, ${unchanged} unchanged`,
  mirrorWrite: (path: string, isNew: boolean) => `  ${isNew ? "+" : "~"} ${path}`,
  mirrorRemove: (path: string) => `  - ${path}`,
  mirrorKept: (path: string) => `  = ${path} (no longer returned by the tool, but cited: change the citation, then refresh)`,
  mirrorNext: "Then: plancia check, and a commit of .plancia/mirror/.",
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
  unknownField: (type: string, field: string, fields: string) => `No ${type} has the field "${field}". Fields: ${fields}.`,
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
  noSchema: (root: string) => `No .plancia/schema.yaml in ${root}: this repo is not set up for Plancia. plancia init proposes one.`,
  initHead: (n: number) => `What repeats in this repo, read with the schema above (${n} ${n === 1 ? "type" : "types"}):`,
  initNothing: "Nothing repeats enough to make a type: the schema indexes the documents only. Add types by hand, or ask your agent to follow https://plancia.xyz/setup.md.",
  initCount: (n: number, files: boolean) => `${n} ${files ? (n === 1 ? "file" : "files") : n === 1 ? "item" : "items"}`,
  initProblems: (n: number) => (n ? `With it, plancia check would find ${n} ${n === 1 ? "problem" : "problems"} in the repo.` : "With it, plancia check finds no problems."),
  initWriteHint: "Nothing written. Adjust it if needed, then: plancia init --write (it writes only .plancia/schema.yaml), and plancia check.",
  initWritten: "Written: .plancia/schema.yaml, the only file. Next: plancia check, then plancia today.",
  unsafeWrite: (file: string) => `plancia: nothing written to ${file}: it is not a file of this repo (outside it, in .git/ or behind a symbolic link).`,
  hooksPrint: (file: string, agent: string) => `Nothing written: plancia hooks ${agent} --write saves it as ${file} (Plancia's entries replaced, the others kept).`,
  hooksWritten: (file: string, agent: string) =>
    agent === "codex"
      ? `Written: ${file}. Codex runs project hooks once you trust them: open Codex in this repo and review them with /hooks.`
      : `Written: ${file}. Cursor reads it at the next agent session; Hooks in Cursor's settings shows them.`,
  hooksSame: (file: string) => `${file} already has Plancia's hooks: nothing to write.`,
  initExists: "This repo already has .plancia/schema.yaml: plancia init --write --force replaces it.",
  initExistsHint: "This repo already has .plancia/schema.yaml: nothing written (--write --force replaces it).",
  unknownCommand: (c: string) => `unknown command: ${c}`,
  usage: "usage",
  archiveTitle: (label: string) => `${label} · archive`,
  hook: {
    rules: `Plancia's method in this repo (.plancia/schema.yaml says where each kind of item lives):
- Ask the index before reading files: plancia show <ID>, radius <ID>, find <type>, today. Answers come with file and line.
- When something changes, update everything that depends on it in the same turn: the post-edit hook lists who cites what you touched. Done items move to their archive by themselves.
- The repo is the truth: project state, plans and rules go in its files, not in your memory.
- Before a push, plancia check must report no problems: the pre-push hook stops a push that has them.`,
    brief: "Where this repo stands:",
    viaNpx: "The plancia command is not installed here: run it as npx plancia-cli <command> (or npm install -g plancia-cli once).",
    behind: (b: string, n: number) => `${b}: ${n} ${n === 1 ? "commit" : "commits"} on the remote to pull (as of the last fetch)`,
    ahead: (b: string, n: number) => `${b}: ${n} ${n === 1 ? "commit" : "commits"} not pushed yet`,
    uncommitted: (n: number) => `${n} ${n === 1 ? "file" : "files"} with uncommitted changes`,
    missingLog: (day: string, path: string, skill = true) => `No log for ${day}, a day with commits: write ${path} from the commits${skill ? " with /log" : ""}`,
    overdue: (list: string) => `Overdue: ${list}`,
    outsideArchive: (n: number) => `${n === 1 ? "1 done item" : `${n} done items`} still outside the archive: plancia archive --write`,
    inbox: (n: number) => `${n === 1 ? "1 note" : `${n} notes`} left for you in .plancia/inbox/: plancia today`,
    staleMirrors: (list: string, skill = true) => `Mirrors not refreshed for ${MIRROR_DAYS} days or more: ${list}. Refresh them ${skill ? "with /mirror" : "from their tool's MCP server, with plancia mirror <tool> --write"}`,
    mirrorEdited: (tool: string) => `This file is a mirror of ${tool}: the next refresh overwrites it. Make the change in ${tool}, then refresh the mirror.`,
    othersChanged: (list: string) => `Changed by others since yesterday: ${list}. What cites them may need a look: plancia radius <ID>`,
    unlogged: (when: string, what: string, skill = true) => `Work without a log from the session of ${when}: ${what}. Rebuild it ${skill ? "with /log" : "from the commits, in the day's log"}`,
    closedIds: (ids: string) => `closed ${ids}`,
    files: (n: number, list: string) => `${n} ${n === 1 ? "file" : "files"} (${list})`,
    more: (k: number) => `and ${k} more`,
    archivedNow: (list: string) => `Moved to the archive: ${list}.`,
    pushStopped: "Push stopped by Plancia: plancia check finds problems in the repo (in the working folder, uncommitted files included).",
    pushFix: "Fix them, commit and push again. Only if the person explicitly asks to publish anyway: PLANCIA_PUSH_UNCHECKED=1 before git push.",
    askLog: (what: string, already: string | null, skill = true) =>
      `Plancia: this session has work that is not in the log yet (${what}). Before you finish, write the entry ${skill ? "with the log skill, checks included" : "in the day's log (the schema's log key says where), then run plancia check"}.` +
      (already ? ` You already wrote an entry at ${already}: add the new points to it instead of opening another.` : "") +
      " If the work does not deserve an entry (trials, undone edits, temporary files), write nothing. Then end with one line about the log; if your previous answer ended with questions or decisions for the person, repeat them briefly, since they are the last thing they read.",
    editedFiles: (list: string) => `files edited: ${list}`,
  },
  nothingToArchive: "Nothing to archive: no done item outside its archive.",
  toArchive: (n: string) => `To archive (${n}):`,
  archived: (n: string) => `Archived (${n}):`,
  writeHint: "plancia archive --write moves them.",
  changelogHead: (project: string, n: string, since: string | undefined) => `${project}: ${n} closed${since ? ` since ${since}` : ""}, newest first`,
  changelogNone: (since: string | undefined) => `Nothing closed${since ? ` since ${since}` : ""}: no done task and no decision taken.`,
  undated: "No date (not committed yet, or closed before the history tells)",
  changelogTitle: "Changelog",
  undatedShort: "Earlier",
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
  plancia hooks <codex | cursor> [--write]     the same hooks for Codex or Cursor: .codex/hooks.json, .cursor/hooks.json
  plancia init [--write] [--force] [--json]    propose .plancia/schema.yaml for the files already here; --write saves it
  plancia changelog [--since YYYY-MM-DD] [--json | --md]   tasks closed and decisions taken, by date, from the git history
  plancia mirror [<tool> --write] < records.json   a tool outside the repo (Linear, Notion) as read-only Markdown in .plancia/mirror/<tool>/
  plancia read                                 the index as JSON, for other tools
  plancia hook <session-start | post-edit | pre-push | stop> [--agent claude|codex|cursor]   the hooks (event on stdin)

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
  yesterday: "ieri",
  onDay: (day) => `il ${day}`,
  changeNew: "nuovo",
  changeRemoved: "tolto",
  changeEdited: "modificato",
  notPulled: "non ancora scaricato",
  changedByOthers: (n) => `Cambiati da altri da ieri (${n})`,
  othersChanged: (item, cited, when, author, what, pulled) =>
    `${item} cita ${cited}, cambiato ${when} da ${author} (${what})${pulled ? "" : ", non ancora scaricato: prima git pull"}. Controlla che ${item} regga ancora prima di committare.`,
  inDays: (d) => `tra ${d}g`,
  more: (n) => `  … e altri ${n}`,
  inbox: (n) => `Note per te in .plancia/inbox (${n}): falle o trasformale in attività, poi cancella il file`,
  staleMirrors: (n) => `Copie non aggiornate da ${MIRROR_DAYS} giorni o più (${n}): aggiornale dal loro strumento (plancia mirror <strumento>)`,
  mirrorAge: (tool, refreshed, days) => `  ${tool.padEnd(10)} aggiornata il ${refreshed}, ${days} giorni fa`,
  mirrorUsage: "plancia mirror [<strumento> [--write] [--scope <testo>] [--json] < record.json]",
  mirrorNone: "Nessuna copia in .plancia/mirror/. Per farne una: leggi lo strumento dal suo server MCP, poi plancia mirror <strumento> --write < record.json (vedi /docs/mirrors/).",
  mirrorList: (n) => `Copie in .plancia/mirror/ (${n})`,
  mirrorRow: (tool, refreshed, items, pages, scope) => `  ${tool.padEnd(10)} ${refreshed}  ${items} ${items === 1 ? "elemento" : "elementi"}${pages ? `, ${pages} ${pages === 1 ? "pagina" : "pagine"}` : ""}${scope ? `  · ${scope}` : ""}`,
  mirrorBadJson: (e) => `I record su stdin non sono JSON: ${e}`,
  mirrorInvalid: (n) => `Niente scritto: prima ${n === 1 ? "va corretto 1 record" : `vanno corretti ${n} record`}`,
  mirrorHead: (tool, write) => (write ? `Copia di ${tool} aggiornata:` : `Copia di ${tool}, cosa cambierebbe (--write per applicare):`),
  mirrorCounts: (written, removed, kept, unchanged) => `  ${written} scritti, ${removed} tolti, ${kept} tenuti perché il repo li cita, ${unchanged} invariati`,
  mirrorWrite: (path, isNew) => `  ${isNew ? "+" : "~"} ${path}`,
  mirrorRemove: (path) => `  - ${path}`,
  mirrorKept: (path) => `  = ${path} (lo strumento non lo restituisce più, ma è citato: cambia la citazione, poi aggiorna)`,
  mirrorNext: "Poi: plancia check, e un commit di .plancia/mirror/.",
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
  unknownField: (type, field, fields) => `Nessun ${type} ha il campo "${field}". Campi: ${fields}.`,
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
  noSchema: (root) => `Nessun .plancia/schema.yaml in ${root}: questo repo non è configurato per Plancia. plancia init ne propone uno.`,
  initHead: (n) => `Cosa si ripete in questo repo, letto con lo schema qui sopra (${n} ${n === 1 ? "tipo" : "tipi"}):`,
  initNothing: "Niente si ripete abbastanza da farne un tipo: lo schema indicizza solo i documenti. Aggiungi i tipi a mano, o chiedi al tuo agente di seguire https://plancia.xyz/setup.md.",
  initCount: (n, files) => `${n} ${files ? "file" : n === 1 ? "elemento" : "elementi"}`,
  initProblems: (n) => (n ? `Con questo schema, plancia check troverebbe ${n} ${n === 1 ? "problema" : "problemi"} nel repo.` : "Con questo schema, plancia check non trova problemi."),
  initWriteHint: "Niente scritto. Correggilo se serve, poi: plancia init --write (scrive solo .plancia/schema.yaml), e plancia check.",
  initWritten: "Scritto: .plancia/schema.yaml, l'unico file. Poi: plancia check, e plancia today.",
  unsafeWrite: (file) => `plancia: niente scritto in ${file}: non è un file di questo repo (è fuori, in .git/ o dietro un link simbolico).`,
  hooksPrint: (file, agent) => `Niente scritto: plancia hooks ${agent} --write lo salva come ${file} (le voci di Plancia sostituite, le altre tenute).`,
  hooksWritten: (file, agent) =>
    agent === "codex"
      ? `Scritto: ${file}. Codex esegue gli hook di progetto dopo che li approvi: apri Codex in questo repo e rivedili con /hooks.`
      : `Scritto: ${file}. Cursor lo legge alla prossima sessione dell'agente; Hooks nelle impostazioni di Cursor li mostra.`,
  hooksSame: (file) => `${file} ha già gli hook di Plancia: niente da scrivere.`,
  initExists: "Questo repo ha già .plancia/schema.yaml: plancia init --write --force lo sostituisce.",
  initExistsHint: "Questo repo ha già .plancia/schema.yaml: niente scritto (--write --force lo sostituisce).",
  unknownCommand: (c) => `comando sconosciuto: ${c}`,
  usage: "uso",
  archiveTitle: (label) => `${label} · archivio`,
  hook: {
    rules: `Il metodo di Plancia in questo repo (.plancia/schema.yaml dice dove sta ogni tipo di elemento):
- Chiedi all'indice prima di leggere i file: plancia show <ID>, radius <ID>, find <tipo>, today. Le risposte hanno file e riga.
- Quando qualcosa cambia, aggiorna nello stesso turno tutto quello che ne dipende: l'hook dopo ogni modifica elenca chi cita quello che hai toccato. Le voci fatte vanno nell'archivio da sole.
- Il repo è la verità: stato del progetto, piani e regole stanno nei suoi file, non nella tua memoria.
- Prima di un push, plancia check non deve trovare problemi: l'hook prima del push ferma un push che ne ha.`,
    brief: "A che punto è questo repo:",
    viaNpx: "Il comando plancia non è installato qui: lancialo come npx plancia-cli <comando> (o npm install -g plancia-cli una volta).",
    behind: (b, n) => `${b}: ${n} commit sul remoto da prendere (all'ultimo fetch)`,
    ahead: (b, n) => `${b}: ${n} commit non ancora inviati`,
    uncommitted: (n) => `${n} file con modifiche non committate`,
    missingLog: (day, path, skill = true) => `Manca il log del ${day}, giorno con commit: scrivi ${path} dai commit${skill ? " con /log" : ""}`,
    overdue: (list) => `Scadute: ${list}`,
    outsideArchive: (n) => `${n === 1 ? "1 voce fatta" : `${n} voci fatte`} ancora fuori dall'archivio: plancia archive --write`,
    inbox: (n) => `${n === 1 ? "1 nota lasciata" : `${n} note lasciate`} per te in .plancia/inbox/: plancia today`,
    staleMirrors: (list, skill = true) => `Copie non aggiornate da ${MIRROR_DAYS} giorni o più: ${list}. Aggiornale ${skill ? "con /mirror" : "dal server MCP del loro strumento, con plancia mirror <strumento> --write"}`,
    mirrorEdited: (tool) => `Questo file è una copia di ${tool}: il prossimo aggiornamento lo sovrascrive. Fai la modifica in ${tool}, poi aggiorna la copia.`,
    othersChanged: (list) => `Cambiati da altri da ieri: ${list}. Chi li cita può aver bisogno di uno sguardo: plancia radius <ID>`,
    unlogged: (when, what, skill = true) => `Lavoro senza log dalla sessione del ${when}: ${what}. Ricostruiscilo ${skill ? "con /log" : "dai commit, nel log del giorno"}`,
    closedIds: (ids) => `chiuse ${ids}`,
    files: (n, list) => `${n} file (${list})`,
    more: (k) => `e altri ${k}`,
    archivedNow: (list) => `Spostate nell'archivio: ${list}.`,
    pushStopped: "Push fermato da Plancia: plancia check trova problemi nel repo (nella cartella di lavoro, compresi i file non committati).",
    pushFix: "Correggili, fai commit e rifai il push. Solo se la persona chiede esplicitamente di pubblicare lo stesso: PLANCIA_PUSH_UNCHECKED=1 davanti a git push.",
    askLog: (what, already, skill = true) =>
      `Plancia: in questa sessione c'è lavoro non ancora nel log (${what}). Prima di chiudere scrivi la voce ${skill ? "con la skill log, controlli compresi" : "nel log del giorno (lo dice la chiave log dello schema), poi lancia plancia check"}.` +
      (already ? ` Hai già scritto una voce alle ${already}: aggiungi i punti nuovi a quella invece di aprirne un'altra.` : "") +
      " Se il lavoro non merita una voce (prove, modifiche annullate, file temporanei), non scrivere niente. Poi chiudi con una riga sul log; se la risposta di prima finiva con domande o decisioni per la persona, ripetile in breve, perché sono l'ultima cosa che legge.",
    editedFiles: (list) => `file modificati: ${list}`,
  },
  nothingToArchive: "Niente da archiviare: nessun elemento fatto fuori dal suo archivio.",
  toArchive: (n) => `Da archiviare (${n}):`,
  archived: (n) => `Archiviati (${n}):`,
  writeHint: "plancia archive --write li sposta.",
  changelogHead: (project, n, since) => `${project}: ${n} chiusi${since ? ` dal ${since}` : ""}, dai più recenti`,
  changelogNone: (since) => `Niente di chiuso${since ? ` dal ${since}` : ""}: nessuna task fatta e nessuna decisione presa.`,
  undated: "Senza data (non ancora committati, o chiusi prima di quanto dice la storia)",
  changelogTitle: "Changelog",
  undatedShort: "Prima",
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
  plancia hooks <codex | cursor> [--write]     gli stessi hook per Codex o Cursor: .codex/hooks.json, .cursor/hooks.json
  plancia init [--write] [--force] [--json]    propone .plancia/schema.yaml per i file che ci sono già; --write lo salva
  plancia changelog [--since AAAA-MM-GG] [--json | --md]   task chiuse e decisioni prese, per data, dalla storia di git
  plancia mirror [<strumento> --write] < record.json   uno strumento fuori dal repo (Linear, Notion) come Markdown di sola lettura in .plancia/mirror/<strumento>/
  plancia read                                 l'indice come JSON, per altri strumenti
  plancia hook <session-start | post-edit | pre-push | stop> [--agent claude|codex|cursor]   gli hook (evento su stdin)

Opzioni: --root <cartella> (di default: il repo git in cui sei), --schema <file>.
Lingua: PLANCIA_LANG=en|it, altrimenti la lingua del sistema.`,
};

export const TEXT: Record<Lang, Text> = { en, it };

/** "3 times", "1 file", "2 volte": a count with the word of its language. */
export function count(t: Text, n: number, word: keyof Text["word"] | string): string {
  const [one, many] = t.word[word] ?? [word, `${word}s`];
  return t.plural(n, one, many);
}
