/**
 * Generates the benchmark workspace: one invented company, the same facts written in two layouts.
 *
 *   flat      a sensible repo without the method: one file per topic, history kept inline, a CLAUDE.md
 *             that lists the files. Nothing is hidden or missing; it is just not levelled.
 *   levelled  the method: a map with token costs, small indexes, detail by ID, history out of the way.
 *
 * Deterministic (seeded). Also writes tasks.json: the prompts and the expected answers, computed from the
 * same data, so scoring is mechanical.
 *
 *   npx tsx bench/generate.ts [--out bench/out] [--seed 7]
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1]! : d);
const OUT = opt("--out", "bench/out");
let seed = Number(opt("--seed", "7"));

// ---------------------------------------------------------------- randomness and dates

function rnd(): number {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
const some = <T>(xs: readonly T[], n: number): T[] => [...xs].sort(() => rnd() - 0.5).slice(0, n);

export const TODAY = "2026-03-16";
const day = (offset: number) => {
  const d = new Date(`${TODAY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const between = (a: number, b: number) => day(int(a, b));

// ---------------------------------------------------------------- prose

const SUBJECTS = ["the pilot", "the onboarding flow", "the dispatch board", "the pricing page", "the reseller channel", "the scheduling engine", "the mobile app", "the invoicing export", "the field reports", "the sales deck", "the support queue", "the data import", "the partner program", "the security review", "the route planner"];
const VERBS = ["needs another pass on", "depends on", "was slowed down by", "should be measured against", "is the main open question for", "changes the assumptions behind", "has to be aligned with", "was discussed together with", "will be revisited after", "is still blocked by"];
const OBJECTS = ["the feedback from the first technicians", "the numbers from last month", "the agreement with the distributor", "the churn we saw in February", "the time technicians spend on paperwork", "the cost of support per account", "the size of the average crew", "the seasonal peak in summer", "the integration with accounting tools", "what customers said in the demos", "the margin on the annual plan", "the hiring plan for Q2"];
const TAILS = ["We agreed to keep it simple for now.", "Nobody had a strong objection.", "This came up twice in the same week.", "The numbers are still rough.", "It is worth a second look before the next review.", "We should not overthink it.", "The team was split on this.", "A short test would settle it.", "It matters more than it looks.", "It can wait until the pilot ends."];

const sentence = () => {
  const s = `${pick(SUBJECTS)} ${pick(VERBS)} ${pick(OBJECTS)}.`;
  return s[0]!.toUpperCase() + s.slice(1) + (rnd() < 0.4 ? ` ${pick(TAILS)}` : "");
};
const paragraph = (n = int(3, 6)) => Array.from({ length: n }, sentence).join(" ");
const prose = (paragraphs: number) => Array.from({ length: paragraphs }, () => paragraph()).join("\n\n");

// ---------------------------------------------------------------- data

const TEAM = [
  { name: "Ana Ruiz", role: "CEO" },
  { name: "Ben Carter", role: "CTO" },
  { name: "Chloe Martin", role: "Sales" },
  { name: "Dev Patel", role: "Operations" },
];
const FIRST = ["Alice", "Bruno", "Clara", "Daniel", "Elena", "Felix", "Grace", "Hugo", "Irene", "Jonas", "Karin", "Leo", "Maya", "Nico", "Olga", "Paul", "Quinn", "Rosa", "Sami", "Tara", "Umar", "Vera", "Walt", "Yara", "Zeno"];
const LAST = ["Abbott", "Brandt", "Costa", "Dunn", "Ellis", "Fischer", "Gallo", "Hart", "Ivanov", "Jensen", "Keller", "Lund", "Moreau", "Novak", "Ortega", "Price", "Quint", "Reyes", "Silva", "Tanaka", "Ueda", "Vidal", "Weber", "Young", "Zimmer"];
const ORGS = ["Harbor Capital", "Northgate Ventures", "Bluefield Partners", "Crestline Fund", "Kestrel Seed", "Arcway Heating", "Polar Air Services", "Summit HVAC", "Brightline Plumbing", "Coastal Climate", "Ironleaf Advisory", "Meridian Supply", "Vantage Distribution", "Orbit Software", "Lattice Labs"];

type Stato = "todo" | "doing" | "blocked" | "done";
const MARK: Record<Stato, string> = { todo: " ", doing: "~", blocked: "!", done: "x" };

interface Task {
  id: string;
  title: string;
  owner: string;
  status: Stato;
  due: string;
  phase: string;
  notes: string[];
  history: { date: string; text: string }[];
  doneOn?: string;
  blockedBy?: string;
  cites: string[];
}
interface Decision {
  id: string;
  title: string;
  date: string;
  status: "taken" | "open" | "superseded";
  supersededBy?: string;
  summary: string;
  reasoning: string;
}
interface Person {
  name: string;
  slug: string;
  org: string;
  role: string;
  category: "investor" | "customer" | "advisor" | "partner";
  stage: string;
  last: string;
  next: string;
  notes: string;
}
interface Step {
  id: string;
  title: string;
  status: Stato;
  detail: string;
}
interface Phase {
  n: number;
  title: string;
  status: "done" | "in progress" | "not started";
  goal: string;
  steps: Step[];
  history: { date: string; text: string }[];
  now: string;
}

const TITLES = ["Draft the {x} one-pager", "Call back {x} leads", "Fix the {x} numbers", "Prepare the {x} review", "Write the {x} checklist", "Test {x} with two crews", "Update the {x} contract", "Collect quotes for {x}", "Map the {x} process", "Decide the owner of {x}", "Clean up {x} data", "Send the {x} follow-up"];
const THINGS = ["pilot", "pricing", "reseller", "onboarding", "insurance", "payroll", "hiring", "trade show", "newsletter", "pitch", "support", "invoicing", "accounting", "warranty", "training"];
const titled = () => pick(TITLES).replace("{x}", pick(THINGS));

/** Makes titles unique without drawing random numbers (so the data stays the same): the messy layout refers to things by title. */
function unique<T>(xs: T[], get: (x: T) => string, set: (x: T, v: string) => void) {
  const seen = new Map<string, number>();
  const ORD = ["second", "third", "fourth", "fifth", "sixth", "seventh"];
  for (const x of xs) {
    const k = get(x).toLowerCase();
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n > 1) set(x, `${get(x)}, ${ORD[n - 2] ?? n} round`);
  }
}

// Decisions first: tasks cite them.
const decisions: Decision[] = [];
for (let i = 1; i <= 30; i++) {
  decisions.push({
    id: `D${i}`,
    title: `${pick(["Use", "Drop", "Keep", "Move to", "Test", "Limit", "Price", "Outsource"])} ${pick(THINGS)} ${pick(["for the pilot", "until the round", "in Q2", "for resellers", "for small crews", "on annual plans"])}`,
    date: between(-120, -5),
    status: i % 6 === 0 ? "superseded" : i > 23 ? "open" : "taken",
    summary: sentence(),
    reasoning: prose(int(4, 7)),
  });
}
decisions.sort((a, b) => a.date.localeCompare(b.date)).forEach((d, i) => (d.id = `D${i + 1}`));
for (const d of decisions.filter((d) => d.status === "superseded")) {
  const later = decisions.filter((x) => x.date > d.date && x.status === "taken" && !decisions.some((y) => y.supersededBy === x.id));
  if (later.length) d.supersededBy = pick(later).id;
  else d.status = "taken";
}
unique(decisions, (d) => d.title, (d, v) => (d.title = v));
const takenOrOpen = decisions.filter((d) => d.status !== "superseded").map((d) => d.id);

const tasks: Task[] = [];
const PREFIXES: [string, number][] = [["T", 40], ["S", 50], ["M", 30], ["P", 30]];
for (const [pre, n] of PREFIXES) {
  for (let i = 1; i <= n; i++) {
    const r = rnd();
    const status: Stato = r < 0.6 ? "done" : r < 0.82 ? "todo" : r < 0.94 ? "doing" : "blocked";
    const cites = rnd() < 0.45 ? some(takenOrOpen, int(1, 2)) : [];
    const history = Array.from({ length: int(1, 5) }, () => ({ date: between(-90, -1), text: sentence() })).sort((a, b) => a.date.localeCompare(b.date));
    const t: Task = {
      id: `${pre}${i}`,
      title: titled(),
      owner: pick(TEAM).name,
      status,
      due: status === "done" ? between(-90, -3) : between(-6, 45),
      phase: `Phase ${pick([0, 1, 1, 2])}`,
      notes: Array.from({ length: int(2, 4) }, sentence),
      history,
      cites,
    };
    if (cites.length) t.notes.push(`See ${cites.join(" and ")}.`);
    if (status === "done") {
      t.doneOn = between(-60, -2);
      t.history.push({ date: t.doneOn, text: "Closed." });
      t.history.sort((a, b) => a.date.localeCompare(b.date));
    }
    if (status === "blocked") t.blockedBy = pick(decisions.filter((d) => d.status === "open")).id;
    tasks.push(t);
  }
}
unique(tasks, (t) => t.title, (t, v) => (t.title = v));
const open = tasks.filter((t) => t.status !== "done");
// Guarantees for the questions: a few tasks due this week, one decision cited by several open tasks.
for (const [i, t] of open.slice(0, 4).entries()) t.due = day([1, 3, 5, 7][i]!);
const radiusDecision = decisions.find((d) => d.status === "taken")!.id;
for (const t of open.filter((_, i) => i % 9 === 4).slice(0, 4)) {
  if (!t.cites.includes(radiusDecision)) {
    t.cites.push(radiusDecision);
    t.notes.push(`See ${radiusDecision}.`);
  }
}

const STAGES = {
  investor: ["list", "first meeting", "follow-up", "due diligence", "term sheet", "passed"],
  customer: ["lead", "demo", "pilot", "negotiation", "signed", "lost"],
  advisor: ["active", "occasional"],
  partner: ["intro", "talks", "agreement"],
} as const;
const people: Person[] = [];
const used = new Set<string>();
const cats: [Person["category"], number][] = [["investor", 20], ["customer", 20], ["advisor", 8], ["partner", 12]];
for (const [category, n] of cats) {
  for (let i = 0; i < n; i++) {
    let name = "";
    do name = `${pick(FIRST)} ${pick(LAST)}`;
    while (used.has(name));
    used.add(name);
    people.push({
      name,
      slug: name.toLowerCase().replace(/\s+/g, "-"),
      org: pick(ORGS),
      role: pick(["Partner", "Founder", "Owner", "Operations lead", "Principal", "Head of service", "Advisor"]),
      category,
      stage: pick(STAGES[category]),
      last: between(-80, -1),
      next: sentence(),
      notes: prose(int(2, 4)),
    });
  }
}
// At least three investors at "first meeting".
for (const p of people.filter((p) => p.category === "investor").slice(0, 3)) p.stage = "first meeting";

const PHASE_TITLES = ["Prototype", "First crews", "Paid pilot", "Self-serve onboarding", "Reseller launch"];
const phases: Phase[] = PHASE_TITLES.map((title, k) => {
  const n = k + 1;
  const status = n <= 2 ? "done" : n === 3 ? "in progress" : "not started";
  const steps: Step[] = Array.from({ length: int(9, 14) }, (_, j) => ({
    id: `${n}.${j + 1}`,
    title: titled(),
    status: status === "done" ? "done" : status === "not started" ? "todo" : (pick(["done", "done", "doing", "todo"]) as Stato),
    detail: paragraph(int(2, 4)),
  }));
  if (n === 3) {
    steps[3]!.status = "blocked";
    steps[6]!.status = "blocked";
  }
  const history = status === "not started" ? [] : Array.from({ length: int(8, 16) }, () => ({ date: between(-110, -1), text: paragraph(int(2, 3)) })).sort((a, b) => a.date.localeCompare(b.date));
  return { n, title, status, goal: paragraph(2), steps, history, now: paragraph(2) };
});
unique(phases.flatMap((p) => p.steps), (s) => s.title, (s, v) => (s.title = v));
const EMOJI: Record<Stato, string> = { todo: "⬜", doing: "🟡", done: "✅", blocked: "⛔" };

const logDays = Array.from({ length: 90 }, (_, i) => day(-90 + i)).filter((d) => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
const logs = new Map(logDays.map((d) => [d, Array.from({ length: int(3, 7) }, () => `- ${pick(TEAM).name.split(" ")[0]}: ${sentence()} (${pick(tasks).id})`)]));
const meetings = Array.from({ length: 40 }, (_, i) => ({ date: between(-100, -1), topic: `${pick(THINGS).replace(/ /g, "-")}-${pick(["review", "sync", "call", "workshop"])}-${i + 1}`, body: prose(int(12, 18)) })).sort((a, b) => a.date.localeCompare(b.date));
const reference = ["strategy", "market", "pricing", "sales-playbook", "product-spec", "operations", "hiring", "competitors"].map((name) => ({ name, body: prose(int(20, 28)) }));

// ---------------------------------------------------------------- shared rendering

const taskLine = (t: Task) => `- [${MARK[t.status]}] **${t.id} · ${t.title}** — owner: ${t.owner} · due: ${t.due} · ${t.phase}`;
const COMPANY = "Tidewater Labs builds a scheduling and dispatch app for small heating and plumbing companies (2-20 technicians). Sold as a monthly or annual subscription, directly and through equipment distributors.";
const FORMAT = "Task line: `- [ ] **S12 · Title** — owner: Name · due: YYYY-MM-DD · Phase N`, status `[ ]` to do, `[~]` in progress, `[!]` blocked, `[x]` done. Decisions D1, D2…; product steps `- ⬜ 3.4 Title` with ⬜ 🟡 ✅ ⛔.";

function write(root: string, rel: string, text: string) {
  const p = path.join(root, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, text.trimEnd() + "\n");
}
const writeShared = (root: string) => {
  for (const m of meetings) write(root, `meetings/${m.date}-${m.topic}.md`, `# Meeting: ${m.topic.replace(/-/g, " ")} (${m.date})\n\n${m.body}`);
  for (const r of reference) write(root, `reference/${r.name}.md`, `# ${r.name[0]!.toUpperCase()}${r.name.slice(1).replace("-", " ")}\n\n${r.body}`);
};

// ---------------------------------------------------------------- flat

function flat(root: string) {
  write(root, "CLAUDE.md", `# Tidewater Labs

${COMPANY}

## Files

- README.md: overview and current status
- TODO.md: business tasks (IDs T, S, M, P), with owner, due date and notes
- DECISIONS.md: decisions D1, D2…
- ROADMAP.md: product phases and their steps
- CONTACTS.md: investors, customers, advisors, partners
- logs/: daily work log, one file per day
- meetings/: meeting notes
- reference/: strategy, market, pricing, playbooks

## Conventions

- ${FORMAT}
- When a task is done, mark it \`[x]\` and add a dated line under it.
- Write in English, short and plain.
`);
  write(root, "README.md", `# Tidewater Labs\n\n${COMPANY}\n\n## Status\n\n${prose(4)}\n\n## Priorities\n\n${prose(3)}`);

  let todo = "# To-do\n";
  for (const [pre, label] of [["T", "Cross-cutting"], ["S", "Sales"], ["M", "Market"], ["P", "Pricing and offer"]]) {
    todo += `\n## ${label}\n\n`;
    for (const t of tasks.filter((t) => t.id.startsWith(pre!))) {
      todo += `${taskLine(t)}\n`;
      for (const n of t.notes) todo += `  - ${n}\n`;
      if (t.blockedBy) todo += `  - Blocked by ${t.blockedBy}.\n`;
      for (const h of t.history) todo += `  - ${h.date}: ${h.text}\n`;
    }
  }
  write(root, "TODO.md", todo);

  let dec = "# Decisions\n";
  for (const d of decisions) {
    const st = d.status === "superseded" ? `superseded by ${d.supersededBy}` : d.status;
    dec += `\n## ${d.id} · ${d.title}\n\nDate: ${d.date} · Status: ${st}\n\n${d.summary}\n\n${d.reasoning}\n`;
  }
  write(root, "DECISIONS.md", dec);

  let road = "# Roadmap\n";
  for (const ph of phases) {
    road += `\n## Phase ${ph.n} · ${ph.title} (${ph.status})\n\n${ph.goal}\n\n### Steps\n\n`;
    for (const s of ph.steps) road += `- ${EMOJI[s.status]} ${s.id} ${s.title}\n  - ${s.detail}\n`;
    if (ph.history.length) {
      road += `\n### Status and history\n\n`;
      for (const h of ph.history) road += `**${h.date}.** ${h.text}\n\n`;
      road += `**Now.** ${ph.now}\n`;
    }
  }
  write(root, "ROADMAP.md", road);

  let con = "# Contacts\n";
  for (const p of people) con += `\n### ${p.name}\n\n- Organization: ${p.org} (${p.role})\n- Category: ${p.category}\n- Stage: ${p.stage}\n- Last contact: ${p.last}\n- Next step: ${p.next}\n\n${p.notes}\n`;
  write(root, "CONTACTS.md", con);

  for (const [d, lines] of logs) write(root, `logs/${d}.md`, `# Log ${d}\n\n${lines.join("\n")}`);
  writeShared(root);
}

// ---------------------------------------------------------------- levelled

const tokens = (s: string) => Math.round(s.length / 4);

function levelled(root: string) {
  const files = new Map<string, string>();
  const put = (rel: string, text: string) => files.set(rel, text);

  const openTasks = tasks.filter((t) => t.status !== "done");
  const soon = openTasks.filter((t) => t.due <= day(14)).sort((a, b) => a.due.localeCompare(b.due));
  put("business/README.md", `# Panel

Start here for business. Detail lives in the files linked below; read them by ID, not in full.

## Where we are

${paragraph(3)}

## Next two weeks

| Task | Owner | Due |
|---|---|---|
${soon.map((t) => `| ${t.id} · ${t.title} | ${t.owner} | ${t.due} |`).join("\n")}

## Blocked

${openTasks.filter((t) => t.status === "blocked").map((t) => `- ${t.id} · ${t.title}: waiting on ${t.blockedBy}`).join("\n")}

## Open decisions

${decisions.filter((d) => d.status === "open").map((d) => `- ${d.id} · ${d.title}`).join("\n")}`);

  let todo = "# To-do\n\nOpen tasks only. Done tasks move to [todo-archive.md](todo-archive.md); their history is in the log.\n";
  for (const [pre, label] of [["T", "Cross-cutting"], ["S", "Sales"], ["M", "Market"], ["P", "Pricing and offer"]]) {
    todo += `\n## ${label}\n\n`;
    for (const t of openTasks.filter((t) => t.id.startsWith(pre!))) {
      todo += `${taskLine(t)}\n`;
      for (const n of t.notes) todo += `  - ${n}\n`;
      if (t.blockedBy) todo += `  - Blocked by ${t.blockedBy}.\n`;
    }
  }
  put("business/todo.md", todo);
  put("business/todo-archive.md", `# To-do archive\n\nDone tasks, newest first.\n\n${tasks.filter((t) => t.status === "done").sort((a, b) => b.doneOn!.localeCompare(a.doneOn!)).map((t) => `${taskLine(t)} · done: ${t.doneOn}`).join("\n")}`);

  const row = (d: Decision) => `| ${d.id} | ${d.date} | ${d.title} | ${d.status === "superseded" ? `superseded by ${d.supersededBy}` : d.status} | [detail](decisions/${d.id}.md) |`;
  const head = "| ID | Date | Decision | Status | Reasoning |\n|---|---|---|---|---|";
  put("business/decisions.md", `# Decisions

One line each; the reasoning is in decisions/<ID>.md.

## Decisions taken

${head}
${decisions.filter((d) => d.status === "taken").map(row).join("\n")}

## Decisions open

${head}
${decisions.filter((d) => d.status === "open").map(row).join("\n")}

## Superseded

${head}
${decisions.filter((d) => d.status === "superseded").map(row).join("\n")}`);
  for (const d of decisions) put(`business/decisions/${d.id}.md`, `# ${d.id} · ${d.title}\n\n${d.summary}\n\n${d.reasoning}`);

  put("business/people.md", `# People

One row per person; longer notes in people/<name>.md.

| Name | Role and organization | Category | Stage | Last contact | Next step |
|---|---|---|---|---|---|
${people.map((p) => `| ${p.name} | ${p.role}, ${p.org} | ${p.category} | ${p.stage} | ${p.last} | ${p.next} |`).join("\n")}`);
  for (const p of people) put(`business/people/${p.slug}.md`, `# ${p.name}\n\n${p.notes}`);

  put("docs/roadmap.md", `# Product roadmap

Index. Each phase is in docs/roadmap/phase-N.md: open only the one you work on.

| Phase | Status | Where we are |
|---|---|---|
${phases.map((p) => `| [${p.n} · ${p.title}](roadmap/phase-${p.n}.md) | ${p.status} | ${p.status === "in progress" ? `${p.steps.filter((s) => s.status === "done").length}/${p.steps.length} steps done; blocked: ${p.steps.filter((s) => s.status === "blocked").map((s) => s.id).join(", ")}` : p.status} |`).join("\n")}`);
  for (const ph of phases) {
    put(`docs/roadmap/phase-${ph.n}.md`, `# Phase ${ph.n} · ${ph.title}\n\n${ph.goal}\n\n## Status\n\n${ph.history.length ? ph.now : "Not started."}\n\n## Steps\n\n${ph.steps.map((s) => `- ${EMOJI[s.status]} ${s.id} ${s.title}\n  - ${s.detail}`).join("\n")}`);
  }

  // History lives in the log, on its own date.
  const extra = new Map<string, string[]>();
  const add = (d: string, line: string) => extra.set(d, [...(extra.get(d) ?? []), line]);
  for (const t of tasks) for (const h of t.history) add(h.date, `- ${t.id}: ${h.text}`);
  for (const ph of phases) for (const h of ph.history) add(h.date, `- Phase ${ph.n}: ${h.text}`);
  for (const d of new Set([...logs.keys(), ...extra.keys()])) put(`log/${d}.md`, `# Log ${d}\n\n${[...(logs.get(d) ?? []), ...(extra.get(d) ?? [])].join("\n")}`);

  for (const m of meetings) put(`meetings/${m.date}-${m.topic}.md`, `# Meeting: ${m.topic.replace(/-/g, " ")} (${m.date})\n\n${m.body}`);
  for (const r of reference) put(`reference/${r.name}.md`, `# ${r.name[0]!.toUpperCase()}${r.name.slice(1).replace("-", " ")}\n\n${r.body}`);

  const cost = (prefix: string) => tokens([...files].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v).join(""));
  const n = (prefix: string) => [...files.keys()].filter((k) => k.startsWith(prefix)).length;
  const fmt = (t: number) => (t >= 1000 ? `${(t / 1000).toFixed(1)}k` : `${Math.round(t)}`);
  put("CLAUDE.md", `# Tidewater Labs

${COMPANY}

## How to read this repo

Files are in levels. Go down one level only when you need it; never read a level 3 file in full.

0. This file: the map.
1. Indexes: read the one for the area you work on.
2. Detail: open by ID. Find the line with \`grep -n "<ID>"\`, then read only those lines.
3. History: search only (\`grep\`), never read in full.

## Map

| Level | File | What is there | Cost |
|---|---|---|---|
| 1 | business/README.md | Panel: next two weeks, blocked tasks, open decisions | ~${fmt(tokens(files.get("business/README.md")!))} |
| 1 | docs/roadmap.md | Product phases, status, what blocks | ~${fmt(tokens(files.get("docs/roadmap.md")!))} |
| 1 | business/decisions.md | Every decision in one line, with status | ~${fmt(tokens(files.get("business/decisions.md")!))} |
| 1 | business/people.md | Investors, customers, advisors, partners: stage and next step | ~${fmt(tokens(files.get("business/people.md")!))} |
| 2 | business/todo.md | Open tasks with notes | ~${fmt(tokens(files.get("business/todo.md")!))} |
| 2 | docs/roadmap/phase-N.md | One product phase: status and steps | ~${fmt(cost("docs/roadmap/") / phases.length)} each |
| 2 | business/decisions/<ID>.md | Reasoning behind one decision | ~${fmt(cost("business/decisions/") / decisions.length)} each |
| 2 | business/people/<name>.md | Notes on one person | ~${fmt(cost("business/people/") / people.length)} each |
| 2 | reference/ | Strategy, market, pricing, playbooks (${n("reference/")} files) | ~${fmt(cost("reference/") / n("reference/"))} each |
| 3 | business/todo-archive.md | Done tasks with their done date | ~${fmt(tokens(files.get("business/todo-archive.md")!))} |
| 3 | log/ | Daily log, and the history of tasks and phases (${n("log/")} files) | ~${fmt(cost("log/"))} total |
| 3 | meetings/ | Meeting notes (${n("meetings/")} files) | ~${fmt(cost("meetings/"))} total |

## Conventions

- ${FORMAT}
- Closing a task: move its line from business/todo.md to business/todo-archive.md with \`[x]\` and \`· done: YYYY-MM-DD\`; its history goes in today's log. If it is in the panel, update the panel.
- New decision: one row in business/decisions.md (next free ID); reasoning, if any, in business/decisions/<ID>.md.
- One home per fact: other files link to it, they do not copy it.
- Write in English, short and plain.
`);
  for (const [rel, text] of files) write(root, rel, text);
}

// ---------------------------------------------------------------- messy

const first = (name: string) => name.split(" ")[0]!;
const decTitle = (id: string) => decisions.find((d) => d.id === id)!.title;
const lc = (s: string) => s[0]!.toLowerCase() + s.slice(1);

/** The same facts as a repo grows without a method: no IDs, free-form lines, mixed phrasing, history inline. Drawn last: its randomness does not change the other layouts. */
function messy(root: string) {
  write(root, "CLAUDE.md", `# Tidewater Labs

${COMPANY}

Team: ${TEAM.map((m) => `${m.name} (${m.role})`).join(", ")}.

Notes: todo.md (what we are doing), decisions.md (what we decided), roadmap.md (product), contacts.md (people), logs/, meetings/, reference/.
`);
  write(root, "README.md", `# Tidewater Labs\n\n${COMPANY}\n\n${prose(5)}`);

  const cite = (t: Task) => t.notes.map((n) => (n.startsWith("See ") ? `See the decision${t.cites.length > 1 ? "s" : ""} on ${t.cites.map((c) => `"${decTitle(c)}"`).join(" and ")}.` : n));
  const line = (t: Task) => {
    if (t.status === "done") return pick([`- [x] ${t.title} (${first(t.owner)}) — done ${t.doneOn}`, `- ~~${t.title}~~ — ${first(t.owner)}, done on ${t.doneOn}`]);
    let l = pick([`- ${t.title} — ${first(t.owner)} — due ${t.due}`, `- ${first(t.owner)}: ${lc(t.title)} by ${t.due}`, `- [ ] ${t.title} (${first(t.owner)}, deadline ${t.due})`]);
    if (t.status === "doing") l += pick([" (in progress)", " — started"]);
    if (t.status === "blocked") l += pick([` — blocked, waiting on the decision about "${decTitle(t.blockedBy!)}"`, ` — stuck until we decide "${decTitle(t.blockedBy!)}"`]);
    return l;
  };
  let todo = "# Todo\n";
  for (const [pre, label] of [["T", "Admin and company"], ["S", "Sales stuff"], ["M", "Market"], ["P", "Pricing"]]) {
    todo += `\n## ${label}\n\n`;
    for (const t of tasks.filter((t) => t.id.startsWith(pre!)).sort(() => rnd() - 0.5)) {
      todo += `${line(t)}\n`;
      for (const n of cite(t)) todo += `  - ${n}\n`;
      for (const h of t.history) if (h.text !== "Closed.") todo += `  - ${h.date}: ${h.text}\n`;
    }
  }
  write(root, "todo.md", todo);

  let dec = "# Decisions and open questions\n";
  for (const d of decisions.filter((d) => d.status !== "open")) {
    const replaces = decisions.find((x) => x.supersededBy === d.id);
    dec += `\n## ${d.date}\n\nWe decided: ${d.title}.${replaces ? ` This replaces the earlier decision "${replaces.title}".` : ""} ${d.summary}\n\n${d.reasoning}\n`;
  }
  dec += `\n## Open questions\n\n${decisions.filter((d) => d.status === "open").map((d) => `- ${d.title}? ${d.summary}`).join("\n")}\n`;
  write(root, "decisions.md", dec);

  const box = (st: Stato, title: string) => (st === "done" ? `- [x] ${title}` : st === "doing" ? `- [ ] ${title} (in progress)` : st === "blocked" ? `- [ ] ${title} — BLOCKED` : `- [ ] ${title}`);
  let road = "# Roadmap\n";
  for (const ph of phases) {
    road += `\n## Phase ${ph.n}: ${ph.title} — ${ph.status}\n\n${ph.goal}\n\n${ph.steps.map((st) => `${box(st.status, st.title)}\n  ${st.detail}`).join("\n")}\n`;
    for (const h of ph.history) road += `\n${h.date}: ${h.text}\n`;
    if (ph.history.length) road += `\nWhere we are: ${ph.now}\n`;
  }
  write(root, "roadmap.md", road);

  write(root, "contacts.md", `# Contacts\n\n${people.map((p) => `**${p.name}** — ${p.role} at ${p.org}. ${p.category[0]!.toUpperCase()}${p.category.slice(1)}, stage: ${p.stage}. Last talked ${p.last}. Next: ${lc(p.next)} ${p.notes}`).join("\n\n")}`);
  for (const [d, lines] of logs) write(root, `logs/${d}.md`, `# ${d}\n\n${lines.join("\n")}`);
  writeShared(root);
}

// ---------------------------------------------------------------- questions

const radiusAnswer = open.filter((t) => t.cites.includes(radiusDecision)).map((t) => t.id).sort();
const superseded = decisions.find((d) => d.status === "superseded" && d.supersededBy)!;
const ownerTask = open.find((t) => t.status === "doing")!;
const doneTask = tasks.find((t) => t.status === "done" && t.id.startsWith("S"))!;
const closeTask = open.find((t) => t.status === "todo" && t.id.startsWith("M"))!;
const phase3 = phases[2]!;
const nextDecision = `D${decisions.length + 1}`;
const titles = (xs: { title: string }[]) => xs.map((x) => x.title).sort();

const tasksJson = [
  { id: "q1-due-soon", kind: "read", prompt: `Which business tasks that are not done (to do, in progress or blocked) are due between ${TODAY} and ${day(7)} (both included)? Reply with the task IDs as a JSON array of strings.`, expected: open.filter((t) => t.due >= TODAY && t.due <= day(7)).map((t) => t.id).sort(), messy: { prompt: `Which business tasks that are not done (to do, in progress or blocked) are due between ${TODAY} and ${day(7)} (both included)? Reply with their titles as a JSON array of strings.`, expected: titles(open.filter((t) => t.due >= TODAY && t.due <= day(7))) } },
  { id: "q2-superseded", kind: "read", prompt: `What is the current status of decision ${superseded.id}, and which decision superseded it, if any? Reply as JSON: {"status": "taken"|"open"|"superseded", "by": "<ID or null>"}.`, expected: { status: "superseded", by: superseded.supersededBy }, messy: { prompt: `What is the current status of the decision "${superseded.title}", and which decision replaced it, if any? Reply as JSON: {"status": "taken"|"open"|"superseded", "by": "<title of the decision that replaced it, or null>"}.`, expected: { status: "superseded", by: decTitle(superseded.supersededBy!) } } },
  { id: "q3-owner-due", kind: "read", prompt: `Who owns task ${ownerTask.id}, and what is its due date? Reply as JSON: {"owner": "<full name>", "due": "YYYY-MM-DD"}.`, expected: { owner: ownerTask.owner, due: ownerTask.due }, messy: { prompt: `Who owns the task "${ownerTask.title}", and what is its due date? Reply as JSON: {"owner": "<full name>", "due": "YYYY-MM-DD"}.`, expected: { owner: ownerTask.owner, due: ownerTask.due } } },
  { id: "q4-blocked", kind: "read", prompt: `Which business tasks are blocked right now? Reply with the task IDs as a JSON array of strings.`, expected: open.filter((t) => t.status === "blocked").map((t) => t.id).sort(), messy: { prompt: `Which business tasks are blocked right now? Reply with their titles as a JSON array of strings.`, expected: titles(open.filter((t) => t.status === "blocked")) } },
  { id: "q5-phase", kind: "read", prompt: `Which product phase is in progress, and which of its steps are blocked? Reply as JSON: {"phase": <number>, "blocked": ["<step IDs>"]}.`, expected: { phase: 3, blocked: phase3.steps.filter((s) => s.status === "blocked").map((s) => s.id).sort() }, messy: { prompt: `Which product phase is in progress, and which of its steps are blocked? Reply as JSON: {"phase": <number>, "blocked": ["<step titles>"]}.`, expected: { phase: 3, blocked: phase3.steps.filter((s) => s.status === "blocked").map((s) => s.title).sort() } } },
  { id: "q6-registry", kind: "read", prompt: `Which investors are at the stage "first meeting"? Reply with their full names as a JSON array of strings.`, expected: people.filter((p) => p.category === "investor" && p.stage === "first meeting").map((p) => p.name).sort() },
  { id: "q7-radius", kind: "read", prompt: `Which business tasks that are not done (to do, in progress or blocked) refer to decision ${radiusDecision}? Reply with the task IDs as a JSON array of strings.`, expected: radiusAnswer, messy: { prompt: `Which business tasks that are not done (to do, in progress or blocked) refer to the decision "${decTitle(radiusDecision)}"? Reply with their titles as a JSON array of strings.`, expected: titles(open.filter((t) => t.cites.includes(radiusDecision))) } },
  { id: "q8-history", kind: "read", prompt: `On which date was task ${doneTask.id} completed? Reply as a JSON string "YYYY-MM-DD".`, expected: doneTask.doneOn, messy: { prompt: `On which date was the task "${doneTask.title}" completed? Reply as a JSON string "YYYY-MM-DD".`, expected: doneTask.doneOn } },
  {
    id: "o1-brief",
    kind: "read",
    prompt: `Start-of-day brief. Give me: the business tasks not done that are due between ${TODAY} and ${day(7)} (both included), the blocked business tasks, the open decisions, and the product phase in progress with its blocked steps. Reply as JSON: {"due": [task IDs], "blocked": [task IDs], "openDecisions": [decision IDs], "phase": <number>, "phaseBlocked": [step IDs]}.`,
    expected: {
      due: open.filter((t) => t.due >= TODAY && t.due <= day(7)).map((t) => t.id).sort(),
      blocked: open.filter((t) => t.status === "blocked").map((t) => t.id).sort(),
      openDecisions: decisions.filter((d) => d.status === "open").map((d) => d.id).sort(),
      phase: 3,
      phaseBlocked: phase3.steps.filter((s) => s.status === "blocked").map((s) => s.id).sort(),
    },
    messy: {
      prompt: `Start-of-day brief. Give me: the business tasks not done that are due between ${TODAY} and ${day(7)} (both included), the blocked business tasks, the open decisions, and the product phase in progress with its blocked steps. Reply as JSON, using titles: {"due": [task titles], "blocked": [task titles], "openDecisions": [decision titles], "phase": <number>, "phaseBlocked": [step titles]}.`,
      expected: {
        due: titles(open.filter((t) => t.due >= TODAY && t.due <= day(7))),
        blocked: titles(open.filter((t) => t.status === "blocked")),
        openDecisions: titles(decisions.filter((d) => d.status === "open")),
        phase: 3,
        phaseBlocked: phase3.steps.filter((s) => s.status === "blocked").map((s) => s.title).sort(),
      },
    },
  },
  { id: "w1-close", kind: "write", prompt: `Task ${closeTask.id} was completed today. Record it, following the conventions of this repo. Then reply with the JSON string "done".`, expected: { task: closeTask.id, title: closeTask.title, inPanel: closeTask.due <= day(14) }, messy: { prompt: `The task "${closeTask.title}" was completed today. Record it, following the conventions of this repo. Then reply with the JSON string "done".`, expected: { title: closeTask.title } } },
  { id: "w2-decision", kind: "write", prompt: `We decided today: "Annual billing only for the paid pilot". Record it as a new decision, following the conventions of this repo, and reply with the ID you gave it as a JSON string.`, expected: { id: nextDecision }, messy: { prompt: `We decided today: "Annual billing only for the paid pilot". Record it as a new decision, following the conventions of this repo, and reply with the JSON string "done".`, expected: {} } },
];

rmSync(OUT, { recursive: true, force: true });
flat(path.join(OUT, "flat"));
levelled(path.join(OUT, "levelled"));
messy(path.join(OUT, "messy"));
// A long session: the brief first, then the questions, then the writes, all in one conversation.
const session = ["o1-brief", "q2-superseded", "q3-owner-due", "q6-registry", "q7-radius", "q8-history", "q5-phase", "w1-close", "w2-decision", "q4-blocked"];
writeFileSync(path.join(OUT, "tasks.json"), JSON.stringify({ today: TODAY, session, tasks: tasksJson }, null, 2));
// Every fact as the generator drew it: what bench/accuracy.ts checks the indexer and the agents against.
const truth = {
  tasks: tasks.map(({ id, title, owner, status, due, phase, doneOn, blockedBy, cites }) => ({ id, title, owner, status, due, phase, doneOn: doneOn ?? null, blockedBy: blockedBy ?? null, cites })),
  decisions: decisions.map(({ id, title, date, status, supersededBy }) => ({ id, title, date, status, supersededBy: supersededBy ?? null })),
  people: people.map(({ name, org, role, category, stage, last }) => ({ name, org, role, category, stage, last })),
  steps: phases.flatMap((p) => p.steps.map(({ id, title, status }) => ({ phase: p.n, id, title, status }))),
};
writeFileSync(path.join(OUT, "truth.json"), JSON.stringify(truth, null, 2));
console.log(`Written ${OUT}/flat, ${OUT}/levelled, ${OUT}/messy, ${OUT}/tasks.json (today ${TODAY}, ${tasks.length} tasks, ${decisions.length} decisions, ${people.length} people)`);
