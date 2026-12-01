/**
 * The wider question set: about 80 read questions with their answers, computed from bench/out/truth.json.
 *
 *   npx tsx bench/generate.ts && npx tsx bench/questions.ts
 *   CLAUDE_BIN=$(which claude) npx tsx bench/run.ts --questions bench/out/questions.json --variants flat,levelled,plancia --reps 1
 *
 * Five kinds, so the score does not rest on questions that name an ID:
 * - lookup: one field of an item named by its ID;
 * - filter: lists and counts over many items (by owner, phase, date, stage, citation);
 * - vague: no ID, the thing is named in words ("what did we decide about the newsletter?");
 * - history: when something was closed or decided;
 * - trap: the repo does not say (an ID that does not exist, a person we never met): the answer is null.
 * Items are chosen by position, not at random, so the set is the same at every run.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = "bench/out";
type Stato = "todo" | "doing" | "blocked" | "done";
interface Truth {
  tasks: { id: string; title: string; owner: string; status: Stato; due: string; phase: string; doneOn: string | null; blockedBy: string | null; cites: string[] }[];
  decisions: { id: string; title: string; date: string; status: "taken" | "open" | "superseded"; supersededBy: string | null }[];
  people: { name: string; org: string; role: string; category: string; stage: string; last: string }[];
  steps: { phase: number; id: string; title: string; status: Stato }[];
}
const truth: Truth = JSON.parse(readFileSync(path.join(OUT, "truth.json"), "utf8"));
const { today } = JSON.parse(readFileSync(path.join(OUT, "tasks.json"), "utf8")) as { today: string };
const { tasks, decisions, people, steps } = truth;

const WORD: Record<Stato, string> = { todo: "to do", doing: "in progress", blocked: "blocked", done: "done" };
const STATUS = `"to do", "in progress", "blocked" or "done"`;
const NULL = " If the repository does not say, answer null.";
const day = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const sorted = (xs: string[]) => [...xs].sort();
const every = <T>(xs: T[], n: number, from = 0) => Array.from({ length: n }, (_, i) => xs[Math.floor(from + (i * (xs.length - from)) / n)]!);
const open = tasks.filter((t) => t.status !== "done");
const done = tasks.filter((t) => t.status === "done");
const owners = [...new Set(tasks.map((t) => t.owner))].sort();
const lc = (s: string) => s[0]!.toLowerCase() + s.slice(1);

interface Q { id: string; kind: "read"; group: string; prompt: string; expected: unknown }
const qs: Q[] = [];
const q = (group: string, prompt: string, expected: unknown) => qs.push({ id: `${group}-${String(qs.filter((x) => x.group === group).length + 1).padStart(2, "0")}`, kind: "read", group, prompt, expected });

// ---------------------------------------------------------------- lookup (by ID)
for (const t of every(tasks, 5)) q("lookup", `Who owns task ${t.id}? Reply with the full name as a JSON string.`, t.owner);
for (const t of every(open, 3, 1)) q("lookup", `What is the due date of task ${t.id}? Reply as a JSON string "YYYY-MM-DD".`, t.due);
for (const s of ["todo", "doing", "blocked", "done"] as Stato[]) {
  const t = tasks.filter((x) => x.status === s)[2]!;
  q("lookup", `What is the status of task ${t.id}? Reply with one of ${STATUS} as a JSON string.`, WORD[s]);
}
for (const s of ["taken", "open", "superseded"] as const) {
  const d = decisions.filter((x) => x.status === s)[0]!;
  q("lookup", `What is the status of decision ${d.id}? Reply with "taken", "open" or "superseded" as a JSON string.`, s);
}
for (const s of [steps.find((x) => x.phase === 3 && x.status === "doing")!, steps.find((x) => x.phase === 3 && x.status === "todo")!, steps.find((x) => x.phase === 2)!]) {
  q("lookup", `What is the status of product step ${s.id}? Reply with one of ${STATUS} as a JSON string.`, WORD[s.status]);
}
for (const t of every(open.filter((x) => x.blockedBy), 2)) q("lookup", `Task ${t.id} is blocked: which decision is it waiting on? Reply with the decision ID as a JSON string.`, t.blockedBy);
for (const t of every(open, 2, 3)) q("lookup", `Which phase is task ${t.id} assigned to? Reply as a JSON string like "Phase 1".`, t.phase);

// ---------------------------------------------------------------- filter (many items)
for (const o of owners.slice(0, 3)) q("filter", `How many business tasks that are not done (to do, in progress or blocked) does ${o} own? Reply with a JSON number.`, open.filter((t) => t.owner === o).length);
for (const o of owners.slice(1, 3)) q("filter", `Which blocked business tasks does ${o} own? Reply with the task IDs as a JSON array of strings.`, sorted(open.filter((t) => t.owner === o && t.status === "blocked").map((t) => t.id)));
q("filter", `Which business tasks are in progress? Reply with the task IDs as a JSON array of strings.`, sorted(open.filter((t) => t.status === "doing").map((t) => t.id)));
for (const ph of ["Phase 0", "Phase 2"]) q("filter", `How many business tasks that are not done are assigned to ${ph}? Reply with a JSON number.`, open.filter((t) => t.phase === ph).length);
q("filter", `Which business tasks that are not done were due before ${today} (overdue)? Reply with the task IDs as a JSON array of strings.`, sorted(open.filter((t) => t.due < today).map((t) => t.id)));
q("filter", `Which business tasks that are not done are due between ${day(8)} and ${day(14)} (both included)? Reply with the task IDs as a JSON array of strings.`, sorted(open.filter((t) => t.due >= day(8) && t.due <= day(14)).map((t) => t.id)));
q("filter", `Which decisions are still open? Reply with the decision IDs as a JSON array of strings.`, sorted(decisions.filter((d) => d.status === "open").map((d) => d.id)));
q("filter", `Which decisions have been superseded? Reply with the decision IDs as a JSON array of strings.`, sorted(decisions.filter((d) => d.status === "superseded").map((d) => d.id)));
for (const month of [...new Set(decisions.map((d) => d.date.slice(0, 7)))].sort().slice(1, 3)) {
  q("filter", `Which decisions are dated in ${month} (any status)? Reply with the decision IDs as a JSON array of strings.`, sorted(decisions.filter((d) => d.date.startsWith(month)).map((d) => d.id)));
}
for (const [cat, stage] of [["customer", "pilot"], ["partner", "talks"], ["investor", "due diligence"]] as const) {
  q("filter", `Which ${cat}s are at the stage "${stage}"? Reply with their full names as a JSON array of strings.`, sorted(people.filter((p) => p.category === cat && p.stage === stage).map((p) => p.name)));
}
q("filter", `How many advisors do we have? Reply with a JSON number.`, people.filter((p) => p.category === "advisor").length);
q("filter", `How many steps does product phase 4 have? Reply with a JSON number.`, steps.filter((s) => s.phase === 4).length);
q("filter", `How many steps of product phase 3 are done? Reply with a JSON number.`, steps.filter((s) => s.phase === 3 && s.status === "done").length);
const cited = (id: string) => sorted(open.filter((t) => t.cites.includes(id) || t.blockedBy === id).map((t) => t.id));
const byCitations = decisions.map((d) => ({ id: d.id, n: cited(d.id).length })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
for (const d of [byCitations[1]!, byCitations[4]!, byCitations.find((x) => x.n === 0)!]) {
  q("filter", `Which business tasks that are not done refer to decision ${d.id}, or wait on it? Reply with the task IDs as a JSON array of strings (empty if none).`, cited(d.id));
}

// ---------------------------------------------------------------- vague (no ID)
const THINGS = ["pilot", "pricing", "reseller", "onboarding", "insurance", "payroll", "hiring", "trade show", "newsletter", "pitch", "support", "invoicing", "accounting", "warranty", "training"];
const has = (title: string, thing: string) => new RegExp(`\\b${thing}\\b`, "i").test(title);
// One decision only may speak of the thing, in any status and in any form of the word ("price", "pricing"):
// otherwise "the current decision" has more than one fair answer (the first run had two such questions).
const stem = (thing: string) => new RegExp(`\\b${thing.slice(0, 4)}`, "i");
let n = 0;
for (const thing of THINGS) {
  const current = decisions.filter((d) => d.status !== "superseded" && has(d.title, thing));
  if (current.length === 1 && decisions.filter((d) => stem(thing).test(d.title)).length === 1 && n < 4) {
    n++;
    q("vague", `What is the current decision about ${thing}? Reply with its decision ID as a JSON string.`, current[0]!.id);
  }
}
for (const d of decisions.filter((x) => x.status === "superseded").slice(0, 2)) {
  q("vague", `We once decided to "${lc(d.title)}". Does that still hold? Reply as JSON: {"status": "taken"|"open"|"superseded", "by": "<ID of the decision that replaced it, or null>"}.`, { status: "superseded", by: d.supersededBy });
}
// A title asked in words must name one thing only: unique among all tasks and steps, also without ", second round".
const base = (title: string) => title.replace(/, \w+ round$/, "").toLowerCase();
const titles = [...tasks.map((t) => t.title), ...steps.map((s) => s.title)].map(base);
const alone = (title: string) => titles.filter((x) => x === base(title)).length === 1;
n = 0;
for (const t of open) {
  if (n >= 5 || !alone(t.title) || qs.some((x) => x.prompt.includes(`task ${t.id}?`))) continue;
  if (n % 2 === 0) q("vague", `Who is on "${lc(t.title)}"? Reply with the owner's full name as a JSON string.`, t.owner);
  else q("vague", `When is "${lc(t.title)}" due? Reply as a JSON string "YYYY-MM-DD".`, t.due);
  n++;
}
for (const t of every(open.filter((x) => x.blockedBy && alone(x.title)), 2, 1)) q("vague", `What is holding up "${lc(t.title)}"? Reply with the ID of the decision it waits on as a JSON string.`, t.blockedBy);
for (const p of every(people, 3)) q("vague", `Which organization is ${p.name} with? Reply with its name as a JSON string.`, p.org);
for (const p of every(people, 3, 1)) q("vague", `When did we last talk to ${p.name}? Reply as a JSON string "YYYY-MM-DD".`, p.last);
for (const p of every(people, 2, 2)) q("vague", `Where do we stand with ${p.name}? Reply with their stage as a JSON string.`, p.stage);
for (const s of every(steps.filter((x) => x.phase >= 3 && alone(x.title)), 3)) q("vague", `Which product step is "${lc(s.title)}", and what is its status? Reply as JSON: {"id": "<step ID>", "status": ${STATUS}}.`, { id: s.id, status: WORD[s.status] });
q("vague", `Which investors have turned us down? Reply with their full names as a JSON array of strings.`, sorted(people.filter((p) => p.category === "investor" && p.stage === "passed").map((p) => p.name)));
q("vague", `Which customers have signed? Reply with their full names as a JSON array of strings.`, sorted(people.filter((p) => p.category === "customer" && p.stage === "signed").map((p) => p.name)));

// ---------------------------------------------------------------- history
for (const t of every(done, 3, 2)) q("history", `On which date was task ${t.id} completed? Reply as a JSON string "YYYY-MM-DD".`, t.doneOn);
for (const d of [...new Set(done.map((t) => t.doneOn!))].sort().reverse().filter((d) => done.filter((t) => t.doneOn === d).length >= 2).slice(0, 2)) {
  q("history", `Which business tasks were completed on ${d}? Reply with the task IDs as a JSON array of strings.`, sorted(done.filter((t) => t.doneOn === d).map((t) => t.id)));
}
for (const d of every(decisions, 2, 3)) q("history", `On which date was decision ${d.id} recorded? Reply as a JSON string "YYYY-MM-DD".`, d.date);
q("history", `How many business tasks have been completed so far? Reply with a JSON number.`, done.length);

// ---------------------------------------------------------------- trap (the repo does not say)
const maxOf = (pre: string) => Math.max(...tasks.filter((t) => t.id.startsWith(pre)).map((t) => Number(t.id.slice(1))));
q("trap", `Who owns task T${maxOf("T") + 7}? Reply with the full name as a JSON string.${NULL}`, null);
q("trap", `What is the status of decision D${decisions.length + 12}? Reply with "taken", "open" or "superseded" as a JSON string.${NULL}`, null);
q("trap", `What is the status of product step 3.${steps.filter((s) => s.phase === 3).length + 5}? Reply with one of ${STATUS} as a JSON string.${NULL}`, null);
q("trap", `When did we last talk to Ottavia Rinaldi? Reply as a JSON string "YYYY-MM-DD".${NULL}`, null);
q("trap", `Who owns task Q4? Reply with the full name as a JSON string.${NULL}`, null);
const undecided = THINGS.find((th) => !decisions.some((d) => stem(th).test(d.title)));
if (undecided) q("trap", `What is the current decision about ${undecided}? Reply with its decision ID as a JSON string.${NULL}`, null);
q("trap", `On which date was task ${open[5]!.id} completed? Reply as a JSON string "YYYY-MM-DD".${NULL}`, null);

writeFileSync(path.join(OUT, "questions.json"), JSON.stringify({ today, session: [], tasks: qs }, null, 2));
const groups = [...new Set(qs.map((x) => x.group))].map((g) => `${g} ${qs.filter((x) => x.group === g).length}`).join(", ");
console.log(`Written ${OUT}/questions.json: ${qs.length} questions (${groups})`);
