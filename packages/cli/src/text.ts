import { MIRROR_STALE_DAYS as MIRROR_DAYS, type Lang } from "@plancia/core";
import type { OverviewFailure } from "./account.ts";
import type { HandoffText } from "./handoff.ts";
import type { PublishFailure } from "./publish.ts";

/** What the `plancia` command says, in every language it speaks. Commands and options stay in English. */

/** How a repo archives its done items: by the hook, by hand, or not at all. */
export type Archiving = "auto" | "manual" | null;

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
  moreAll: (n: number) => `  … and ${n} more (--all)`,
  underWay: (label: string, n: number) => `Under way, file by file: ${label} (${n})`,
  next: "next",
  blockedHere: "blocked:",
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
    rules: (archive: Archiving) => `Plancia's method in this repo (.plancia/schema.yaml says where each kind of item lives):
- Ask the index before reading files: plancia show <ID>, radius <ID>, find <type>, today. Answers come with file and line.
- When something changes, update everything that depends on it in the same turn: the post-edit hook lists who cites what you touched.${archive === "auto" ? " Done items move to their archive by themselves." : archive === "manual" ? " Done items stay where they are until plancia archive --write moves them: ask the user first." : ""}
- The repo is the truth: project state, plans and rules go in its files, not in your memory.
- Something a later session must do and you cannot do now (another area, another branch, after a merge, the user's call): leave a note in .plancia/inbox/YYYY-MM-DD-<slug>.md, one per file, its first line saying what to do.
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
    handoff: (list: string) => `A handoff from an earlier session: ${list}. Read it before anything else and do what its opening asks.`,
    staleMirrors: (list: string, skill = true) => `Mirrors not refreshed for ${MIRROR_DAYS} days or more: ${list}. Refresh them ${skill ? "with /mirror" : "from their tool's MCP server, with plancia mirror <tool> --write"}`,
    mirrorEdited: (tool: string) => `This file is a mirror of ${tool}: the next refresh overwrites it. Make the change in ${tool}, then refresh the mirror.`,
    othersChanged: (list: string) => `Changed by others since yesterday: ${list}. What cites them may need a look: plancia radius <ID>`,
    unlogged: (when: string, what: string, skill = true) => `Work without a log from the session of ${when}: ${what}. Rebuild it ${skill ? "with /log" : "from the commits, in the day's log"}`,
    closedIds: (ids: string) => `closed ${ids}`,
    files: (n: number, list: string) => `${n} ${n === 1 ? "file" : "files"} (${list})`,
    more: (k: number) => `and ${k} more`,
    archivedNow: (list: string) => `Moved to the archive: ${list}.`,
    canArchive: (n: number, file: string) => `${n === 1 ? "1 done item" : `${n} done items`} in ${file} can move to the archive: plancia archive --write, if the user agrees.`,
    parallel: (branch: string) =>
      `Parallel worktree (${branch}): close items with plancia close <ID> --note "…", not by changing their status. Their status, the archive, the Status sections and the index of the roadmap are written on the main checkout after the merge, since other branches touch them too.`,
    closingsWait: (n: number, ids: string) => `${n} ${n === 1 ? "item" : "items"} closed in parallel worktrees (${ids}): plancia closing --write, then rewrite the Status sections and index rows it names`,
    parallelClosed: (ids: string, file: string) =>
      `This is a parallel worktree: closing ${ids} in ${file} conflicts at merge with the other branches. Put the status back as it was and run plancia close <ID> --note "…" instead.`,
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
  emptied: (path: string, heading: string | undefined) => `${path} has nothing open left: rewrite its ${heading ? `"${heading}" section` : "status"}, and its row in the index unless a rollup writes it.`,
  openInside: (id: string, n: number) => `${id} is done but has ${n === 1 ? "an open sub-item" : `${n} open sub-items`}: ${n === 1 ? "it goes" : "they go"} to the archive with it. If ${n === 1 ? "it is" : "they are"} still work, move ${n === 1 ? "it" : "them"} out first.`,
  src: {
    usage: "plancia source [add <file>... [--title <text>] [--outside] [--write] | text <ID | file> [--pages 3-5] | check [<ID>...] [--text <file | ->] | index [--write]] [--type <name>] [--json]",
    noType: "No type of .plancia/schema.yaml holds the sources: turn on the type of one file per card (in the template it is commented out until the first card), or name it with --type <name>.",
    head: (type: string, globs: string, n: number, next: string) => `Sources: type ${type} (${globs}), ${n} ${n === 1 ? "card" : "cards"}, next free ID ${next}`,
    pdf: (found: boolean): string => (found ? "PDF text: pdftotext found." : "PDF text: pdftotext not found (brew install poppler, apt install poppler-utils); until then pass the text with --text."),
    commands: "plancia source add <file> · text <ID> · check <ID> · index",
    missingFile: (f: string) => `${f}: no such file`,
    duplicate: (f: string, ids: string) => `${f} is already a source: ${ids} (same sha256). Nothing written.`,
    outsideRepo: (f: string) => `${f} is outside the repo. Copy it next to the files that use it, or, for a confidential document that stays out of git, add --outside (the card then says "outside the repo" and holds only the summary).`,
    exists: (p: string) => `${p} exists already. Nothing written.`,
    notRead: (p: string, globs: string) => `${p} would not be read by the type (${globs}). Nothing written.`,
    newCard: (id: string, p: string, write: boolean) => (write ? `Written: ${p} (${id}), status "to read". Read the original, fill in the card, then: plancia source check ${id}` : `New card ${id}: ${p} (--write writes it)`),
    original: (f: string, sha: string, pages: number | null) => `  ${f}  sha256 ${sha}${pages ? `  ${pages} pages` : ""}`,
    textHint: (id: string) => `  Its text, page by page: plancia source text ${id} --pages 1-5`,
    noText: (f: string, why: string) => `  ${f}: no text (${why}); pass it with --text`,
    why: { "no-pdftotext": "pdftotext not found", unreadable: "unreadable", unsupported: "a format read neither as text nor as PDF" } as Record<string, string>,
    noCard: (ref: string) => `${ref}: not a card of the sources`,
    outsideCard: (id: string) => `${id}: the original is outside the repo; pass its text with --text`,
    noOriginal: (id: string) => `${id}: the card names no original in the repo (field file)`,
    escaping: (id: string, f: string) => `${id}: ${f} is not a file of this repo: not read`,
    page: (n: number) => `--- page ${n} ---`,
    noQuotes: (id: string, title: string) => `${id} · ${title}: no quotes between quotation marks`,
    checked: (id: string, title: string, found: number, n: number, where: string) => `${id} · ${title}: ${found} of ${n} ${n === 1 ? "quote" : "quotes"} found word for word in ${where}`,
    found: (page: number | undefined, q: string) => `  ✓ ${page ? `file p. ${page}`.padEnd(11) : ""}“${q}”`,
    caseOnly: (line: number, q: string) => `  ~ line ${line}  “${q}”: found only with other capitals`,
    missing: (line: number, q: string, upTo: string | undefined) => `  ✗ line ${line}  “${q}”: not in the original${upTo ? `, which has it only up to “${upTo}”` : ""}`,
    textOne: "--text checks one card at a time: name its ID.",
    noTable: (p: string) => `${p} has no index table (a table whose first column is ID): nothing to write.`,
    noReadme: (p: string) => `${p} does not exist: the index goes in the folder's README, in a table whose first column is ID.`,
    indexSame: (p: string) => `The index of ${p} is up to date.`,
    indexChanged: (p: string, n: number, write: boolean) => (write ? `Written: the index of ${p}, ${n} ${n === 1 ? "card" : "cards"}.` : `The index of ${p} is out of date (${n} ${n === 1 ? "card" : "cards"}): plancia source index --write rewrites it.`),
  },
  ids: {
    none: "Every item has an ID.",
    toAdd: (n: string) => `IDs to add (${n}):`,
    written: (n: string) => `IDs written (${n}):`,
    noScheme: (n: number) => `${n === 1 ? "1 item" : `${n} items`} with no prefix to follow: --prefix <text> gives one (T gives T1, T2…), or write ${n === 1 ? "it" : "them"} by hand:`,
    byHand: (n: number) => `${n === 1 ? "1 item" : `${n} items`} where the pattern takes no ID: write ${n === 1 ? "it" : "them"} by hand:`,
    others: (type: string, n: number) => `${type}: ${n === 1 ? "1 item" : `${n} items`} without ID, in tables: write ${n === 1 ? "it" : "them"} by hand.`,
    nested: (n: number) => `${n === 1 ? "1 sub-item stays" : `${n} sub-items stay`} part of ${n === 1 ? "its item" : "their items"}, without an ID of ${n === 1 ? "its" : "their"} own.`,
    writeHint: "plancia ids --write adds them, after the person's yes.",
    notHere: "This is a parallel worktree: IDs taken here can collide with other branches. Add them on the main checkout. Nothing written.",
    unknownType: (type: string) => `No type called ${type} in the schema.`,
  },
  rollup: {
    none: 'No rollup in the repo. To have one, put <!-- plancia:rollup <type> --> and <!-- /plancia:rollup --> on two lines of a Markdown file: plancia rollup --write fills them.',
    same: (files: string) => `The rollups say what the items say: ${files}.`,
    stale: (files: string) => `Rollups to rewrite: ${files}. plancia rollup --write rewrites them.`,
    written: (files: string) => `Rollups rewritten: ${files}.`,
    notHere: "This is a parallel worktree: the rollups are rewritten on the main checkout, after the merge. Nothing written.",
  },
  handoff: {
    usage: "plancia handoff [--to <name>] [--session <id>] [--write] | plancia handoff search <session> <words>... [--max 20] | plancia handoff search <session> --entry <n>",
    skeleton: {
      title: "Handoff: <the goal of the next session, in one line>",
      opening: (project: string) =>
        `${project}. We continue <the phase or item>: <in one sentence>. When you have read this note, if the session that wrote it is still open, send it three lines: the goal, your first step, what you think is missing; it answers what it knows. Then delete this file: the log keeps the story.`,
      readOnly: "Read only",
      readOnlyLine: "1. <file to open for the work that continues, and why>",
      whereWeStand: "Where we stand",
      checked: (time: string) => `Checked by plancia handoff at ${time}`,
      branch: (branch: string, ahead: number | null, behind: number | null) =>
        ahead === null || behind === null ? `Branch ${branch}, no upstream` : `Branch ${branch}: ${ahead ? `${ahead} ${ahead === 1 ? "commit" : "commits"} not pushed` : "nothing to push"}, ${behind ? `${behind} to pull` : "nothing to pull"} (as of the last fetch)`,
      commits: "Commit",
      closedIn: (ids: string) => `closes ${ids}`,
      notCommitted: "Not committed",
      closedNotCommitted: "Closed and not committed",
      edited: "Edited in the session",
      goal: "Goal of the session",
      discarded: "Tried and discarded",
      discardedLine: "- <what, and why it did not work: so the next session does not try it again>",
      userSaid: "What the person said",
      userSaidLine: '- "<their words, verbatim: preferences and limits the next session must respect>"',
      waiting: "Waiting on the person",
      decisions: "Decisions taken and not yet written",
      technical: "Technical notes",
      technicalLine: "- <processes left running, exact errors, commands that work>",
      missing: "If something is missing",
      search: (id: string) =>
        `The whole conversation that wrote this note, on this machine: plancia handoff search ${id} <words> finds the messages that hold them, plancia handoff search ${id} --entry <n> shows one in full. Search it; never read it whole.`,
      noSearch: "Ask the session that wrote this note, if it is still open; otherwise the log and git are what is left.",
    } satisfies HandoffText,
    head: (file: string) => `The handoff for ${file}: write in place of <…>, delete the sections left empty, then --write (or write the file yourself).`,
    written: (file: string) => `Written: ${file}. Write in place of <…> and delete the sections left empty.`,
    message: (file: string) => `To the next session, as it is: "Handoff in ${file}: read it first, then send me three lines: the goal, your first step, what is missing."`,
    noSession: (id: string) => `No conversation of Claude Code starts with ${id} on this machine (they are kept about 30 days; other agents keep theirs elsewhere).`,
    manySessions: (id: string, list: string) => `More than one conversation starts with ${id}: ${list}. Give more of the ID.`,
    searchHead: (id: string, first: string, last: string, n: number, found: number, words: string) => `Session ${id} (${first} → ${last}, ${n} messages): ${found} ${found === 1 ? "holds" : "hold"} "${words}"`,
    searchMore: (n: number) => `  … and ${n} more (--max)`,
    searchNext: (id: string) => `One in full: plancia handoff search ${id} --entry <n>`,
    noEntry: (n: string, total: number) => `No message ${n}: the conversation has ${total}.`,
    entryHead: (n: number, time: string, role: string) => `#${n} ${time} ${role}`,
    entryCut: (n: number) => `… (${n} more characters)`,
    roles: { user: "person", agent: "agent", call: "call", tool: "result" } as Record<string, string>,
  },
  log: {
    none: "The schema declares no log (the log key, for example log/YYYY-MM-DD.md): this repo keeps none.",
    head: (file: string) => `The entry for ${file}: write the sentences in place of <…>, then append it.`,
    written: (file: string) => `Skeleton appended to ${file}: write the sentences in place of <…>.`,
  },
  publish: {
    usage: "plancia publish [--ref <rev>] [--url <address>] [--dry-run]  (the token in PLANCIA_TOKEN)",
    tokenArgument: "The token goes in PLANCIA_TOKEN, not on the command line, where it stays in the shell's history and in the CI's log. If it was typed there, revoke it (admin revoke-token) and create a new one.",
    built: (ref: string, sha: string, items: number, documents: number, commits: number, mb: string) => `${ref} (${sha}): ${items} items, ${documents} documents, ${commits} commits, ${mb} MB compressed`,
    dryRun: (what: string) => `Would publish ${what}. Nothing sent.`,
    sent: (what: string, where: string, run: number) => `Published ${what} to ${where}: run ${run}.`,
    problems: (n: number) => `${n === 1 ? "1 problem" : `${n} problems`} in the index: the Index screen lists them.`,
    failed: {
      "no-git": () => "Not a git repo: publish sends the index of a commit.",
      "no-ref": (ref: string) => `${ref} is not a commit of this repo.`,
      "no-schema": (ref: string) => `${ref} has no .plancia/schema.yaml: commit and push the schema first, or pass --schema <file>.`,
      "too-large": (mb: string) => `The commit is larger than ${mb} MB, everything in it counted: Plancia does not index a repo this large.`,
      "no-url": () => "No address: --url https://your-plancia or PLANCIA_URL.",
      "bad-url": (url: string) => `${url}: not an address publish can use (https://host, with no user, query or fragment).`,
      "insecure-url": (url: string) => `${url}: the token would travel unencrypted. Use https (plain http only to localhost).`,
      "no-token": () => "No token in PLANCIA_TOKEN: the instance's administrator creates one with npm run admin -w @plancia/web -- create-token <owner/repo>.",
      redirect: (to: string) => `The address redirects (${to}): give the final one with --url.`,
      unreachable: (why: string) => `The instance did not answer (${why}). Nothing changed there; try again.`,
      refused: (why: string) => `The instance refused the index: ${why}.`,
    } satisfies Record<PublishFailure, (detail: string) => string> as Record<PublishFailure, (detail: string) => string>,
  },
  overview: {
    usage: "plancia overview [--days 7] [--json]",
    head: (n: number) => `Your projects on Plancia (${n})`,
    inToday: (n: number) => `Your other projects (${n})`,
    none: "No other project: the instance gives this account access to none.",
    indexed: (when: string) => `indexed ${when}`,
    never: "never indexed",
    counts: (todo: number, doing: number, blocked: number) => `${todo} to do, ${doing} in progress, ${blocked} blocked`,
    decisions: (n: number) => `${n} ${n === 1 ? "decision" : "decisions"} to take`,
    blocked: "blocked",
    error: (why: string) => `last push not indexed: ${why}`,
    noAccount: (file: string) =>
      `No Plancia account on this machine. The instance's administrator creates a personal token (npm run admin -w @plancia/web -- create-personal-token <email>); then, with the token copied: plancia account --url https://your-plancia < token-file (it is read from stdin, never from an argument), or write ${file} by hand.`,
    failedInToday: (why: string) => `Your other projects: not read (${why}). plancia overview says more.`,
    failed: {
      "bad-url": (url: string) => `${url}: not an address the overview can use (https://host, with no user, query or fragment).`,
      "insecure-url": (url: string) => `${url}: the token would travel unencrypted. Use https (plain http only to localhost).`,
      unreachable: (why: string) => `The instance did not answer (${why}).`,
      redirect: (to: string) => `The address redirects (${to}): save the final one with plancia account --url.`,
      refused: (why: string) => `The instance refused the token: ${why}. A revoked token is replaced by a new one from the administrator.`,
      format: (format: string) => `The instance answers in a format this plancia does not read (${format}): update plancia-cli.`,
    } satisfies Record<OverviewFailure, (detail: string) => string> as Record<OverviewFailure, (detail: string) => string>,
  },
  account: {
    usage: "plancia account [--url <address>] [--today | --no-today]  (the token on stdin)",
    tokenArgument: "The token is read from stdin, not from an argument, where it stays in the shell's history.",
    notPersonal: "That is not a personal token (they start with plcu_): the administrator creates one with create-personal-token.",
    none: (file: string) => `No account: ${file} does not exist. plancia account --url https://your-plancia < token-file creates it.`,
    status: (from: string, url: string, today: boolean) => `Account in ${from}: ${url}, token saved (not shown); plancia today ${today ? "ends with your other projects" : "shows this repo only"}.`,
    fromEnv: "PLANCIA_URL and PLANCIA_PERSONAL_TOKEN are set: they take the place of the file, and plancia today shows this repo only.",
    saved: (file: string) => `Saved in ${file}, readable only by you.`,
    needsUrl: "No address yet: plancia account --url https://your-plancia.",
  },
  close: {
    usage: 'plancia close <ID> [--note "what the Status should say"]',
    unknown: (id: string) => `${id}: no item with this ID.`,
    ambiguous: (id: string, where: string) => `${id} is more than one item (${where}): fix the IDs first.`,
    already: (id: string) => `${id} is done already.`,
    parallel: (id: string, file: string) =>
      `Closed ${id} in ${file}, not in its own file: this is a parallel worktree. After the merge, on the main checkout, plancia closing --write sets its status and archives it. Commit ${file} with your work.`,
    closed: (id: string, path: string) => `Closed ${id} in ${path}.`,
    byHand: (id: string, where: string) => `${id}: its status is not in a line Plancia can rewrite (${where}): set it by hand.`,
    none: "No closings waiting in .plancia/closing/.",
    head: (n: number, files: number) => `Closed in parallel worktrees, to apply on the main checkout (${n} in ${files} ${files === 1 ? "file" : "files"}):`,
    entry: (id: string, title: string, note: string | null) => `  ${id.padEnd(6)} ${title}${note ? `  · ${note}` : ""}`,
    writeHint: "plancia closing --write applies them: the statuses, the archive, the closing files removed.",
    notHere: "This is a parallel worktree: closings are applied on the main checkout, after the merge. Nothing written.",
    applied: (n: number) => `Applied (${n}):`,
    left: (n: number) => `Left in their file (${n}):`,
    problem: { unknown: "no item with this ID", ambiguous: "more than one item", "by-hand": "set the status by hand, then remove the line" } as Record<string, string>,
    rewrite: (path: string, notes: string) => `Rewrite the Status of ${path}${notes ? `, with: ${notes}` : ""}, and its row in the index unless a rollup writes it.`,
  },
  help: `plancia: the repo as the indexer reads it, on the local files.

  plancia today [--owner <text>] [--days 7] [--all]   due, blocked, to decide, files under way; notes left for you
  plancia show <ID | path>                     an item or a document, with who cites it
  plancia radius <ID | path>                   everything that cites it, with file and line
  plancia find [<type>] [--where "field~text"] [--fields a,b] [--open]
  plancia check [--file <path>] [--all]        problems to fix in the repo (exit 1 if any)
  plancia map                                  the repo with the cost of every part
  plancia impact <path>                        what an edit to the file touches elsewhere
  plancia archive [--write] [--json]           done items to move to their type's archive; --write moves them
  plancia close <ID> [--note <text>]           close an item; in a parallel worktree, in .plancia/closing/<branch>.md
  plancia ids [<type>] [--prefix <text>] [--write]   IDs for the items that have none; --write adds them
  plancia rollup [--write]                     the rollups of the repo (where each file of a type stands); --write rewrites them
  plancia log [--since HH:MM] [--write]       the skeleton of today's log entry from git; --write appends it
  plancia handoff [--to <name>] [--write]    a handoff for the next session in .plancia/inbox/, its facts checked; search <session> <words> searches the conversation behind it
  plancia closing [--write] [--json]           items closed in parallel worktrees; --write applies them on the main checkout
  plancia hooks <codex | cursor> [--write]     the same hooks for Codex or Cursor: .codex/hooks.json, .cursor/hooks.json
  plancia init [--write] [--force] [--json]    propose .plancia/schema.yaml for the files already here; --write saves it
  plancia changelog [--since YYYY-MM-DD] [--json | --md]   tasks closed and decisions taken, by date, from the git history
  plancia mirror [<tool> --write] < records.json   a tool outside the repo (Linear, Notion) as read-only Markdown in .plancia/mirror/<tool>/
  plancia source [add <file> | text <ID> | check <ID> | index]   sources: a new card, the original's text, quotes checked word for word, the index
  plancia read                                 the index as JSON, for other tools
  plancia publish [--ref <rev>] [--url <address>] [--dry-run]   the index of the commit on the remote, sent to Plancia (repos not on GitHub; token in PLANCIA_TOKEN)
  plancia overview [--days 7] [--json]           every project of your account on a Plancia instance (personal token)
  plancia account [--url <address>] [--today | --no-today] < token   saves that account; --today ends plancia today with your other projects
  plancia hook <session-start | post-edit | pre-push | stop> [--agent claude|codex|cursor]   the hooks (event on stdin)

Options: --root <folder> (default: the git repo you are in), --schema <file>.
No network, except publish.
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
  moreAll: (n) => `  … e altri ${n} (--all)`,
  underWay: (label, n) => `In corso, file per file: ${label} (${n})`,
  next: "prossimo",
  blockedHere: "bloccati:",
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
    rules: (archive) => `Il metodo di Plancia in questo repo (.plancia/schema.yaml dice dove sta ogni tipo di elemento):
- Chiedi all'indice prima di leggere i file: plancia show <ID>, radius <ID>, find <tipo>, today. Le risposte hanno file e riga.
- Quando qualcosa cambia, aggiorna nello stesso turno tutto quello che ne dipende: l'hook dopo ogni modifica elenca chi cita quello che hai toccato.${archive === "auto" ? " Le voci fatte vanno nell'archivio da sole." : archive === "manual" ? " Le voci fatte restano dove sono finché plancia archive --write non le sposta: chiedi prima all'utente." : ""}
- Il repo è la verità: stato del progetto, piani e regole stanno nei suoi file, non nella tua memoria.
- Qualcosa che una sessione successiva deve fare e tu adesso non puoi (un'altra area, un altro branch, dopo un merge, una scelta dell'utente): lascia una nota in .plancia/inbox/AAAA-MM-GG-<slug>.md, una per file, con la prima riga che dice cosa fare.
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
    handoff: (list) => `Un passaggio di consegne da una sessione precedente: ${list}. Leggilo prima di tutto e fai quello che chiede in apertura.`,
    staleMirrors: (list, skill = true) => `Copie non aggiornate da ${MIRROR_DAYS} giorni o più: ${list}. Aggiornale ${skill ? "con /mirror" : "dal server MCP del loro strumento, con plancia mirror <strumento> --write"}`,
    mirrorEdited: (tool) => `Questo file è una copia di ${tool}: il prossimo aggiornamento lo sovrascrive. Fai la modifica in ${tool}, poi aggiorna la copia.`,
    othersChanged: (list) => `Cambiati da altri da ieri: ${list}. Chi li cita può aver bisogno di uno sguardo: plancia radius <ID>`,
    unlogged: (when, what, skill = true) => `Lavoro senza log dalla sessione del ${when}: ${what}. Ricostruiscilo ${skill ? "con /log" : "dai commit, nel log del giorno"}`,
    closedIds: (ids) => `chiuse ${ids}`,
    files: (n, list) => `${n} file (${list})`,
    more: (k) => `e altri ${k}`,
    parallel: (branch) =>
      `Worktree parallelo (${branch}): chiudi gli elementi con plancia close <ID> --note "…", non cambiandone lo stato. Lo stato, l'archivio, le sezioni Status e l'indice della roadmap si scrivono sul checkout principale dopo il merge, perché li toccano anche gli altri branch.`,
    closingsWait: (n, ids) => `${n === 1 ? "1 elemento chiuso" : `${n} elementi chiusi`} in worktree paralleli (${ids}): plancia closing --write, poi riscrivi le sezioni Status e le righe dell'indice che indica`,
    parallelClosed: (ids, file) =>
      `Questo è un worktree parallelo: chiudere ${ids} in ${file} va in conflitto al merge con gli altri branch. Rimetti lo stato com'era e usa plancia close <ID> --note "…".`,
    archivedNow: (list) => `Spostate nell'archivio: ${list}.`,
    canArchive: (n, file) => `${n === 1 ? "1 voce fatta" : `${n} voci fatte`} in ${file} ${n === 1 ? "può andare" : "possono andare"} nell'archivio: plancia archive --write, se l'utente è d'accordo.`,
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
  emptied: (path, heading) => `${path} non ha più niente di aperto: riscrivi ${heading ? `la sezione "${heading}"` : "lo stato"} , e la sua riga nell'indice se non la scrive un riepilogo.`,
  openInside: (id, n) => `${id} è fatto ma ha ${n === 1 ? "un sotto-elemento aperto" : `${n} sotto-elementi aperti`}: ${n === 1 ? "va" : "vanno"} nell'archivio con lui. Se ${n === 1 ? "è" : "sono"} ancora lavoro, ${n === 1 ? "spostalo" : "spostali"} prima.`,
  src: {
    usage: "plancia source [add <file>... [--title <testo>] [--outside] [--write] | text <ID | file> [--pages 3-5] | check [<ID>...] [--text <file | ->] | index [--write]] [--type <nome>] [--json]",
    noType: "Nessun tipo di .plancia/schema.yaml contiene le fonti: attiva il tipo con un file per scheda (nel template è commentato fino alla prima scheda), o indicalo con --type <nome>.",
    head: (type, globs, n, next) => `Fonti: tipo ${type} (${globs}), ${n} ${n === 1 ? "scheda" : "schede"}, prossimo ID libero ${next}`,
    pdf: (found) => (found ? "Testo dei PDF: pdftotext c'è." : "Testo dei PDF: pdftotext non c'è (brew install poppler, apt install poppler-utils); fino ad allora passa il testo con --text."),
    commands: "plancia source add <file> · text <ID> · check <ID> · index",
    missingFile: (f) => `${f}: file inesistente`,
    duplicate: (f, ids) => `${f} è già una fonte: ${ids} (stesso sha256). Niente scritto.`,
    outsideRepo: (f) => `${f} è fuori dal repo. Copialo accanto ai file che lo usano, oppure, per un documento riservato che resta fuori da git, aggiungi --outside (la scheda dice "outside the repo" e tiene solo la sintesi).`,
    exists: (p) => `${p} esiste già. Niente scritto.`,
    notRead: (p, globs) => `${p} non sarebbe letto dal tipo (${globs}). Niente scritto.`,
    newCard: (id, p, write) => (write ? `Scritta: ${p} (${id}), stato "to read". Leggi l'originale, completa la scheda, poi: plancia source check ${id}` : `Nuova scheda ${id}: ${p} (--write la scrive)`),
    original: (f, sha, pages) => `  ${f}  sha256 ${sha}${pages ? `  ${pages} pagine` : ""}`,
    textHint: (id) => `  Il suo testo, pagina per pagina: plancia source text ${id} --pages 1-5`,
    noText: (f, why) => `  ${f}: niente testo (${why}); passalo con --text`,
    why: { "no-pdftotext": "pdftotext non c'è", unreadable: "illeggibile", unsupported: "un formato che non si legge né come testo né come PDF" },
    noCard: (ref) => `${ref}: non è una scheda delle fonti`,
    outsideCard: (id) => `${id}: l'originale è fuori dal repo; passa il suo testo con --text`,
    noOriginal: (id) => `${id}: la scheda non indica un originale nel repo (campo file)`,
    escaping: (id, f) => `${id}: ${f} non è un file di questo repo: non letto`,
    page: (n) => `--- pagina ${n} ---`,
    noQuotes: (id, title) => `${id} · ${title}: nessuna citazione tra virgolette`,
    checked: (id, title, found, n, where) => `${id} · ${title}: ${found} ${n === 1 ? "citazione su 1 trovata" : `citazioni su ${n} trovate`} parola per parola in ${where}`,
    found: (page, q) => `  ✓ ${page ? `p. ${page} del file`.padEnd(15) : ""}“${q}”`,
    caseOnly: (line, q) => `  ~ riga ${line}  “${q}”: trovata solo con maiuscole diverse`,
    missing: (line, q, upTo) => `  ✗ riga ${line}  “${q}”: non è nell'originale${upTo ? `, che coincide solo fino a “${upTo}”` : ""}`,
    textOne: "--text controlla una scheda alla volta: indica il suo ID.",
    noTable: (p) => `${p} non ha una tabella indice (una tabella con ID come prima colonna): niente da scrivere.`,
    noReadme: (p) => `${p} non esiste: l'indice va nel README della cartella, in una tabella con ID come prima colonna.`,
    indexSame: (p) => `L'indice di ${p} è aggiornato.`,
    indexChanged: (p, n, write) => (write ? `Scritto: l'indice di ${p}, ${n} ${n === 1 ? "scheda" : "schede"}.` : `L'indice di ${p} non è aggiornato (${n} ${n === 1 ? "scheda" : "schede"}): plancia source index --write lo riscrive.`),
  },
  ids: {
    none: "Ogni elemento ha un ID.",
    toAdd: (n) => `ID da aggiungere (${n}):`,
    written: (n) => `ID scritti (${n}):`,
    noScheme: (n) => `${n === 1 ? "1 elemento" : `${n} elementi`} senza un prefisso da seguire: --prefix <testo> ne dà uno (T dà T1, T2…), oppure ${n === 1 ? "scrivilo" : "scrivili"} a mano:`,
    byHand: (n) => `${n === 1 ? "1 elemento" : `${n} elementi`} dove il pattern non accetta un ID: ${n === 1 ? "scrivilo" : "scrivili"} a mano:`,
    others: (type, n) => `${type}: ${n === 1 ? "1 elemento" : `${n} elementi`} senza ID, in tabelle: ${n === 1 ? "scrivilo" : "scrivili"} a mano.`,
    nested: (n) => `${n === 1 ? "1 sotto-elemento resta" : `${n} sotto-elementi restano`} ${n === 1 ? "parte del suo elemento" : "parte dei loro elementi"}, senza un ID proprio.`,
    writeHint: "plancia ids --write li aggiunge, dopo il sì della persona.",
    notHere: "Questo è un worktree parallelo: gli ID presi qui possono scontrarsi con altri branch. Aggiungili sul checkout principale. Niente scritto.",
    unknownType: (type) => `Nello schema non c'è un tipo ${type}.`,
  },
  rollup: {
    none: "Nel repo non c'è nessun riepilogo. Per averne uno, metti <!-- plancia:rollup <tipo> --> e <!-- /plancia:rollup --> su due righe di un file Markdown: plancia rollup --write li riempie.",
    same: (files) => `I riepiloghi dicono quello che dicono gli elementi: ${files}.`,
    stale: (files) => `Riepiloghi da riscrivere: ${files}. plancia rollup --write li riscrive.`,
    written: (files) => `Riepiloghi riscritti: ${files}.`,
    notHere: "Questo è un worktree parallelo: i riepiloghi si riscrivono sul checkout principale, dopo il merge. Niente scritto.",
  },
  handoff: {
    usage: "plancia handoff [--to <nome>] [--session <id>] [--write] | plancia handoff search <sessione> <parole>... [--max 20] | plancia handoff search <sessione> --entry <n>",
    skeleton: {
      title: "Passaggio di consegne: <l'obiettivo della prossima sessione, in una riga>",
      opening: (project) =>
        `${project}. Continuiamo <la fase o l'elemento>: <in una frase>. Quando hai letto questa nota, se la sessione che l'ha scritta è ancora aperta, mandale tre righe: l'obiettivo, il tuo primo passo, cosa pensi che manchi; lei risponde con quello che sa. Poi cancella questo file: la storia resta nel log.`,
      readOnly: "Da leggere",
      readOnlyLine: "1. <file da aprire per il lavoro che continua, e perché>",
      whereWeStand: "A che punto siamo",
      checked: (time) => `Controllato da plancia handoff alle ${time}`,
      branch: (branch, ahead, behind) =>
        ahead === null || behind === null ? `Branch ${branch}, senza upstream` : `Branch ${branch}: ${ahead ? `${ahead} commit da pushare` : "niente da pushare"}, ${behind ? `${behind} da tirare giù` : "niente da tirare giù"} (all'ultimo fetch)`,
      commits: "Commit",
      closedIn: (ids) => `chiude ${ids}`,
      notCommitted: "Non committati",
      closedNotCommitted: "Chiusi e non committati",
      edited: "Modificati nella sessione",
      goal: "Obiettivo della sessione",
      discarded: "Provato e scartato",
      discardedLine: "- <cosa, e perché non ha funzionato: così la prossima sessione non lo riprova>",
      userSaid: "Cosa ha detto la persona",
      userSaidLine: '- "<le sue parole, testuali: preferenze e limiti che la prossima sessione deve rispettare>"',
      waiting: "In attesa della persona",
      decisions: "Decisioni prese e non ancora scritte",
      technical: "Note tecniche",
      technicalLine: "- <processi lasciati aperti, errori esatti, comandi che funzionano>",
      missing: "Se manca qualcosa",
      search: (id) =>
        `Tutta la conversazione che ha scritto questa nota, su questa macchina: plancia handoff search ${id} <parole> trova i messaggi che le contengono, plancia handoff search ${id} --entry <n> ne mostra uno intero. Cercala; non leggerla mai tutta.`,
      noSearch: "Chiedi alla sessione che ha scritto questa nota, se è ancora aperta; altrimenti restano il log e git.",
    },
    head: (file) => `Il passaggio di consegne per ${file}: scrivi al posto di <…>, togli le sezioni rimaste vuote, poi --write (o scrivi tu il file).`,
    written: (file) => `Scritto: ${file}. Scrivi al posto di <…> e togli le sezioni rimaste vuote.`,
    message: (file) => `Alla prossima sessione, così com'è: "Passaggio di consegne in ${file}: leggilo per primo, poi mandami tre righe: l'obiettivo, il tuo primo passo, cosa manca."`,
    noSession: (id) => `Nessuna conversazione di Claude Code comincia con ${id} su questa macchina (restano circa 30 giorni; gli altri agenti tengono le loro altrove).`,
    manySessions: (id, list) => `Più di una conversazione comincia con ${id}: ${list}. Scrivi più caratteri dell'ID.`,
    searchHead: (id, first, last, n, found, words) => `Sessione ${id} (${first} → ${last}, ${n} messaggi): ${found} ${found === 1 ? "contiene" : "contengono"} "${words}"`,
    searchMore: (n) => `  … e altri ${n} (--max)`,
    searchNext: (id) => `Uno intero: plancia handoff search ${id} --entry <n>`,
    noEntry: (n, total) => `Nessun messaggio ${n}: la conversazione ne ha ${total}.`,
    entryHead: (n, time, role) => `#${n} ${time} ${role}`,
    entryCut: (n) => `… (altri ${n} caratteri)`,
    roles: { user: "persona", agent: "agente", call: "chiamata", tool: "risultato" },
  },
  log: {
    none: "Lo schema non dichiara un log (la chiave log, per esempio log/YYYY-MM-DD.md): questo repo non ne tiene.",
    head: (file) => `La voce per ${file}: scrivi le frasi al posto di <…>, poi aggiungila.`,
    written: (file) => `Scheletro aggiunto a ${file}: scrivi le frasi al posto di <…>.`,
  },
  publish: {
    usage: "plancia publish [--ref <rev>] [--url <indirizzo>] [--dry-run]  (il token in PLANCIA_TOKEN)",
    tokenArgument: "Il token va in PLANCIA_TOKEN, non sulla riga di comando, dove resta nella storia della shell e nel log della CI. Se è stato scritto lì, revocalo (admin revoke-token) e creane uno nuovo.",
    built: (ref, sha, items, documents, commits, mb) => `${ref} (${sha}): ${items} elementi, ${documents} documenti, ${commits} commit, ${mb} MB compressi`,
    dryRun: (what) => `Pubblicherei ${what}. Niente inviato.`,
    sent: (what, where, run) => `Pubblicato ${what} su ${where}: esecuzione ${run}.`,
    problems: (n) => `${n === 1 ? "1 problema" : `${n} problemi`} nell'indice: li elenca la schermata Indice.`,
    failed: {
      "no-git": () => "Non è un repo git: publish invia l'indice di un commit.",
      "no-ref": (ref) => `${ref} non è un commit di questo repo.`,
      "no-schema": (ref) => `${ref} non ha .plancia/schema.yaml: prima committa e pusha lo schema, o passa --schema <file>.`,
      "too-large": (mb) => `Il commit supera ${mb} MB, contando tutto quello che contiene: Plancia non indicizza un repo così grande.`,
      "no-url": () => "Manca l'indirizzo: --url https://la-tua-plancia o PLANCIA_URL.",
      "bad-url": (url) => `${url}: non è un indirizzo che publish può usare (https://host, senza utente, query o frammento).`,
      "insecure-url": (url) => `${url}: il token viaggerebbe in chiaro. Usa https (http semplice solo verso localhost).`,
      "no-token": () => "Manca il token in PLANCIA_TOKEN: l'amministratore dell'istanza ne crea uno con npm run admin -w @plancia/web -- create-token <owner/repo>.",
      redirect: (to) => `L'indirizzo rimanda altrove (${to}): passa quello finale con --url.`,
      unreachable: (why) => `L'istanza non ha risposto (${why}). Lì non è cambiato niente; riprova.`,
      refused: (why) => `L'istanza ha rifiutato l'indice: ${why}.`,
    },
  },
  overview: {
    usage: "plancia overview [--days 7] [--json]",
    head: (n) => `I tuoi progetti su Plancia (${n})`,
    inToday: (n) => `I tuoi altri progetti (${n})`,
    none: "Nessun altro progetto: l'istanza non dà a questo account accesso ad altri.",
    indexed: (when) => `indicizzato ${when}`,
    never: "mai indicizzato",
    counts: (todo, doing, blocked) => `${todo} da fare, ${doing} in corso, ${blocked} ${blocked === 1 ? "bloccato" : "bloccati"}`,
    decisions: (n) => `${n} ${n === 1 ? "decisione" : "decisioni"} da prendere`,
    blocked: "bloccato",
    error: (why) => `ultimo push non indicizzato: ${why}`,
    noAccount: (file) =>
      `Nessun account di Plancia su questa macchina. L'amministratore dell'istanza crea un token personale (npm run admin -w @plancia/web -- create-personal-token <email>); poi, con il token copiato: plancia account --url https://la-tua-plancia < file-del-token (si legge da stdin, mai da un argomento), oppure scrivi ${file} a mano.`,
    failedInToday: (why) => `I tuoi altri progetti: non letti (${why}). plancia overview dice di più.`,
    failed: {
      "bad-url": (url) => `${url}: non è un indirizzo che la panoramica può usare (https://host, senza utente, query o frammento).`,
      "insecure-url": (url) => `${url}: il token viaggerebbe in chiaro. Usa https (http semplice solo verso localhost).`,
      unreachable: (why) => `L'istanza non ha risposto (${why}).`,
      redirect: (to) => `L'indirizzo rimanda altrove (${to}): salva quello finale con plancia account --url.`,
      refused: (why) => `L'istanza ha rifiutato il token: ${why}. Un token revocato si sostituisce con uno nuovo dall'amministratore.`,
      format: (format) => `L'istanza risponde in un formato che questo plancia non legge (${format}): aggiorna plancia-cli.`,
    },
  },
  account: {
    usage: "plancia account [--url <indirizzo>] [--today | --no-today]  (il token su stdin)",
    tokenArgument: "Il token si legge da stdin, non da un argomento, dove resta nella storia della shell.",
    notPersonal: "Non è un token personale (iniziano con plcu_): l'amministratore ne crea uno con create-personal-token.",
    none: (file) => `Nessun account: ${file} non esiste. plancia account --url https://la-tua-plancia < file-del-token lo crea.`,
    status: (from, url, today) => `Account in ${from}: ${url}, token salvato (non mostrato); plancia today ${today ? "finisce con i tuoi altri progetti" : "mostra solo questo repo"}.`,
    fromEnv: "PLANCIA_URL e PLANCIA_PERSONAL_TOKEN sono impostate: prendono il posto del file, e plancia today mostra solo questo repo.",
    saved: (file) => `Salvato in ${file}, leggibile solo da te.`,
    needsUrl: "Manca ancora l'indirizzo: plancia account --url https://la-tua-plancia.",
  },
  close: {
    usage: 'plancia close <ID> [--note "cosa deve dire lo Status"]',
    unknown: (id) => `${id}: nessun elemento con questo ID.`,
    ambiguous: (id, where) => `${id} è più di un elemento (${where}): prima sistema gli ID.`,
    already: (id) => `${id} è già fatto.`,
    parallel: (id, file) =>
      `Chiuso ${id} in ${file}, non nel suo file: questo è un worktree parallelo. Dopo il merge, sul checkout principale, plancia closing --write ne scrive lo stato e lo archivia. Committa ${file} con il tuo lavoro.`,
    closed: (id, path) => `Chiuso ${id} in ${path}.`,
    byHand: (id, where) => `${id}: il suo stato non è in una riga che Plancia sa riscrivere (${where}): mettilo a mano.`,
    none: "Nessuna chiusura in attesa in .plancia/closing/.",
    head: (n, files) => `Chiusi in worktree paralleli, da applicare sul checkout principale (${n} in ${files} file):`,
    entry: (id, title, note) => `  ${id.padEnd(6)} ${title}${note ? `  · ${note}` : ""}`,
    writeHint: "plancia closing --write li applica: gli stati, l'archivio, i file di chiusura tolti.",
    notHere: "Questo è un worktree parallelo: le chiusure si applicano sul checkout principale, dopo il merge. Niente scritto.",
    applied: (n) => `Applicate (${n}):`,
    left: (n) => `Rimaste nel loro file (${n}):`,
    problem: { unknown: "nessun elemento con questo ID", ambiguous: "più di un elemento", "by-hand": "metti lo stato a mano, poi togli la riga" },
    rewrite: (path, notes) => `Riscrivi lo Status di ${path}${notes ? `, con: ${notes}` : ""}, e la sua riga nell'indice se non la scrive un riepilogo.`,
  },
  help: `plancia: il repo come lo legge l'indicizzatore, sui file locali.

  plancia today [--owner <testo>] [--days 7] [--all]  scadenze, blocchi, decisioni, file in corso; note lasciate per te
  plancia show <ID | percorso>                 un elemento o un documento, con chi lo cita
  plancia radius <ID | percorso>               tutto ciò che lo cita, con file e riga
  plancia find [<tipo>] [--where "campo~testo"] [--fields a,b] [--open]
  plancia check [--file <percorso>] [--all]    problemi da sistemare nel repo (esce con 1 se ce ne sono)
  plancia map                                  il repo con il costo di ogni parte
  plancia impact <percorso>                    cosa tocca altrove una modifica al file
  plancia archive [--write] [--json]           elementi fatti da spostare nell'archivio del loro tipo; --write li sposta
  plancia close <ID> [--note <testo>]          chiude un elemento; in un worktree parallelo, in .plancia/closing/<branch>.md
  plancia ids [<tipo>] [--prefix <testo>] [--write]   ID per gli elementi che non ce l'hanno; --write li aggiunge
  plancia rollup [--write]                     i riepiloghi del repo (a che punto è ogni file di un tipo); --write li riscrive
  plancia log [--since HH:MM] [--write]       lo scheletro della voce di log di oggi, da git; --write la aggiunge
  plancia handoff [--to <nome>] [--write]    un passaggio di consegne per la prossima sessione in .plancia/inbox/, con i fatti controllati; search <sessione> <parole> cerca nella conversazione da cui viene
  plancia closing [--write] [--json]           elementi chiusi in worktree paralleli; --write li applica sul checkout principale
  plancia hooks <codex | cursor> [--write]     gli stessi hook per Codex o Cursor: .codex/hooks.json, .cursor/hooks.json
  plancia init [--write] [--force] [--json]    propone .plancia/schema.yaml per i file che ci sono già; --write lo salva
  plancia changelog [--since AAAA-MM-GG] [--json | --md]   task chiuse e decisioni prese, per data, dalla storia di git
  plancia mirror [<strumento> --write] < record.json   uno strumento fuori dal repo (Linear, Notion) come Markdown di sola lettura in .plancia/mirror/<strumento>/
  plancia source [add <file> | text <ID> | check <ID> | index]   fonti: una scheda nuova, il testo dell'originale, citazioni controllate parola per parola, l'indice
  plancia read                                 l'indice come JSON, per altri strumenti
  plancia publish [--ref <rev>] [--url <indirizzo>] [--dry-run]   l'indice del commit sul remote, inviato a Plancia (repo non su GitHub; token in PLANCIA_TOKEN)
  plancia overview [--days 7] [--json]           tutti i progetti del tuo account su un'istanza di Plancia (token personale)
  plancia account [--url <indirizzo>] [--today | --no-today] < token   salva quell'account; --today fa finire plancia today con i tuoi altri progetti
  plancia hook <session-start | post-edit | pre-push | stop> [--agent claude|codex|cursor]   gli hook (evento su stdin)

Opzioni: --root <cartella> (di default: il repo git in cui sei), --schema <file>.
Niente rete, tranne publish.
Lingua: PLANCIA_LANG=en|it, altrimenti la lingua del sistema.`,
};

export const TEXT: Record<Lang, Text> = { en, it };

/** "3 times", "1 file", "2 volte": a count with the word of its language. */
export function count(t: Text, n: number, word: keyof Text["word"] | string): string {
  const [one, many] = t.word[word] ?? [word, `${word}s`];
  return t.plural(n, one, many);
}
