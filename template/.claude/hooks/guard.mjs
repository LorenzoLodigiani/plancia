#!/usr/bin/env node
// PreToolUse hook on Bash: stops what cannot be undone and keeps unreviewed code off the protected branches.
// The rules of this repo are in guard.json, next to this file:
//   protected  branches that take code only from a pull request
//   free       paths that may be pushed there directly (documents, log), as regular expressions
//   deny       [{ match, why }]  commands never run by the agent
//   merge      "ask" lets a session merge a pull request, one at a time, after a person's click and only with a green review;
//              without it, merging is denied
//   review     the name of the status the review leaves on the commit ("review")
//   ask        [{ match, why }]  commands a person confirms; in a cloud session nobody can, so they are denied
// It reads the text of the command: a script that hides one gets past it. CI is the check behind this one.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const decide = (permissionDecision, permissionDecisionReason) => {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason } }));
  process.exit(0);
};

const DENY = [
  { match: "^gh api\\b(?=.*\\s(-X|-f|-F|--method|--field|--raw-field|--input)).*/statuses/", why: "The status of a commit is written by the review script, not by hand." },
  { match: "^gh api\\b.*(/merges?\\b|mergePullRequest)", why: "Merging a pull request is left to a person, after the checks and the review." },
  { match: "^gh api\\b(?=.*(\\s(-X|--method)[ =]?(PUT|PATCH|POST|DELETE)|\\s(-f|-F|--field|--raw-field|--input))).*(/git/refs|/contents/)", why: "It writes to the repository on GitHub without a push: use a branch and a pull request." },
  { match: "^gh api\\b(?=.*\\bgraphql\\b)(?=.*(\\bmutation\\b|\\bquery=[@$`]|\\s--input\\b))", why: "A GraphQL mutation can merge or write to a branch without a pull request. A query is written in the command itself: from a file or a variable the guard cannot read it." },
  { match: "^gh (repo|release) delete\\b", why: "This cannot be undone." },
  { match: "^git reset\\b.*--hard\\b", why: "It throws away uncommitted work. Commit or stash first, or ask the person to run it." },
  { match: "^git clean\\b(?!.*(\\s-\\w*n|--dry-run))", why: "It deletes files git does not keep. `git clean -n` lists them." },
  { match: "^git checkout\\b(?!.*--(ours|theirs)).*\\s(--|\\.)(\\s|$)", why: "It throws away uncommitted changes to files." },
  { match: "^git checkout (-f\\b|--force\\b|HEAD\\S* \\S)", why: "It throws away uncommitted changes to files." },
  { match: "^git restore\\b(?!.*(--staged|\\s-S\\b)(?!.*(--worktree|\\s-W\\b)))", why: "It throws away uncommitted changes to files. `git restore --staged` is fine." },
  { match: "^git stash (drop|clear)\\b", why: "It deletes stashed work." },
];

/** The simple commands of a shell line, without heredoc bodies; quoted text stays in one piece. `sh -c` is opened. */
export function commands(line) {
  const text = line.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|\)|$)/g, "$3\n");
  const out = [];
  const inside = [];
  let words = [], word = null, i = 0;
  const endWord = () => { if (word !== null) words.push(word); word = null; };
  const end = () => { endWord(); if (words.length) out.push(words); words = []; };
  while (i < text.length) {
    const c = text[i];
    // A comment: an apostrophe in it must not swallow the next lines. Not the # of ${#list}.
    if (c === "#" && word === null && (i === 0 || /[\s;&|(]/.test(text[i - 1]))) { while (i < text.length && text[i] !== "\n") i++; }
    else if (c === "'" || c === '"') {
      let j = i + 1, q = "";
      const escapes = c === '"' || text[i - 1] === "$"; // "…" and $'…'
      while (j < text.length && text[j] !== c) { if (escapes && text[j] === "\\") j++; q += text[j++] ?? ""; }
      if (j >= text.length) throw new Error("a quote is never closed");
      if (c === '"') for (const [, inner] of q.matchAll(/\$\(([^()]*)\)/g)) inside.push(...commands(inner)); // "$(…)" runs too
      word = (word ?? "") + q; i = j + 1;
    } else if (c === "\\") { if (text[i + 1] !== "\n") word = (word ?? "") + (text[i + 1] ?? ""); i += 2; }
    // a brace ends a command only on its own: HEAD@{1} and ${name} are words
    else if (/[;&|\n()`]/.test(c) || (word === null && (c === "}" || (c === "{" && /\s/.test(text[i + 1] ?? " "))))) { end(); i++; }
    else if (/\s/.test(c)) { endWord(); i++; }
    else { word = (word ?? "") + c; i++; }
  }
  end();
  return [...inside, ...out.flatMap((w) => {
    // VAR=x, env, sudo, command, time and the shell's keywords come before the real command.
    // xargs and timeout too, in any order and any number.
    let piped = false;
    for (let size = -1; size !== w.length; ) {
      size = w.length;
      while (w.length && (/^\w+=/.test(w[0]) || /^(env|sudo|command|exec|time|nohup|then|do|else|if|while|!|\$)$/.test(w[0]))) w = w.slice(1);
      if (w[0] === "xargs") { piped = true; let k = 1; while (w[k]?.startsWith("-")) k += /^-[InPLdsaEJRS]$/.test(w[k]) ? 2 : 1; w = w.slice(k); }
      if (w[0] === "timeout") { let k = 1; while (w[k]?.startsWith("-")) k += /^-[ks]$/.test(w[k]) ? 2 : 1; w = w.slice(k + 1); }
    }
    if (/^(.*\/)?(ba|z|da)?sh$/.test(w[0] ?? "") && /^-\w*c$/.test(w[1] ?? "")) return commands(w[2] ?? "");
    if (/\/(git|gh|npm|npx|supabase|vercel|eas|gcloud)$/.test(w[0] ?? "")) w = [path.basename(w[0]), ...w.slice(1)];
    if (piped && /^(git|gh)$/.test(w[0] ?? "")) w = [...w, "$(xargs)"]; // arguments that cannot be read
    return w.length ? [w] : [];
  })];
}

/** `npx -y supabase@2 …` as `supabase …`, `npx eas-cli …` as `eas …`. */
function direct(words) {
  if (words[0] === "npx" || (words[0] === "npm" && words[1] === "exec")) {
    let i = words[0] === "npx" ? 1 : 2;
    while (words[i]?.startsWith("-")) i++;
    words = words.slice(i);
  }
  return words.length ? [words[0].replace(/(?<=.)@.*$/, "").replace(/^eas-cli$/, "eas"), ...words.slice(1)] : words;
}

/** The same command with its options at the end, `gh pr -R a/b merge 3` as `gh pr merge 3 -R a/b`: a rule names the subcommand first. */
const VALUED = new Set(["-R", "--repo", "--workdir", "--project", "--region", "--cwd", "--scope", "-S", "--token", "-t", "--account", "--hostname", "--profile", "--platform", "-p", "-w", "--workspace"]);
const optionsLast = (words) => {
  const option = words.map((w, i) => i > 0 && (w.startsWith("-") || VALUED.has(words[i - 1])));
  return [...words.filter((_, i) => !option[i]), ...words.filter((_, i) => option[i])];
};

/** `git -C <dir> -c k=v push` as `git push`, with the folder it runs in. */
function plain(words, cwd) {
  if (words[0] !== "git") return { words, dir: cwd };
  let dir = cwd, i = 1;
  while (i < words.length && words[i].startsWith("-")) {
    if (words[i] === "-C") dir = path.resolve(cwd, expand(words[i + 1] ?? "."));
    i += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(words[i]) ? 2 : 1;
  }
  return { words: ["git", ...words.slice(i)], dir };
}
const expand = (p) => p.replace(/^~(?=\/|$)|^\$HOME\b|^\$\{HOME\}/, homedir());

/** `before`: the git subcommands that come earlier on the same line, and have not run yet when the guard looks. */
function checkPush(words, dir, rules, before) {
  const git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).trim();
  const args = words.slice(2);
  if (args.some((a) => a === "--dry-run" || /^-\w*n\w*$/.test(a))) return;
  const refs = [];
  for (let i = 0; i < args.length; i++) {
    if (["-o", "--push-option", "--repo", "--receive-pack", "--exec"].includes(args[i])) i++;
    else if (/^\d*[<>]/.test(args[i])) { if (/^\d*[<>]+$/.test(args[i])) i++; }
    else if (!args[i].startsWith("-")) refs.push(args[i].replace(/[<>].*$/, "")); // main>/dev/null
  }
  const force = args.some((a) => a === "--force" || /^-\w*f\w*$/.test(a));
  const lease = args.some((a) => a.startsWith("--force-with-lease"));
  const remove = args.some((a) => a === "--delete" || /^-\w*d\w*$/.test(a));
  if (force || refs.some((r) => r.startsWith("+"))) decide("deny", "A forced push can erase commits on GitHub. On a branch of your own, use --force-with-lease.");
  if (args.some((a) => a === "--all" || a === "--mirror" || a === "--branches")) decide("deny", "Push one branch at a time, by name.");
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  const current = /^\$\(git (branch --show-current|rev-parse --abbrev-ref HEAD)\)$/;
  for (let i = 0; i < refs.length; i++) if (current.test(refs[i])) refs[i] = "HEAD"; else refs[i] = refs[i].replace(/(^|:)@(?=:|$)/g, "$1HEAD");
  if (refs.slice(1).some((r) => r.includes("*") || r === ":")) decide("deny", "Push one branch at a time, by name.");
  if (refs.some((r) => /\$|(?<!@)\{/.test(r))) decide("deny", "The guard cannot see which branch this pushes to: write its name in full.");
  const remote = refs[0] ?? "origin";
  const specs = refs.length > 1 ? refs.slice(1) : [branch];
  for (const spec of specs) {
    const [from, to = from] = spec.split(":");
    const target = (to === "HEAD" ? branch : to).replace(/^(refs\/)?heads\//, "");
    const named = refs.length > 1 && to !== "HEAD";
    if (!named && before.some((c) => ["checkout", "switch", "branch", "worktree"].includes(c))) decide("deny", "The branch changes on the same line: run the push on its own, or name the branch.");
    if (!rules.protected.includes(target)) continue;
    if (before.some((c) => !["add", "status", "diff", "log", "show", "fetch"].includes(c))) decide("deny", `This line changes the commits and then pushes to ${target}: run the push on its own, so the guard sees what it carries.`);
    if (remove || lease || from === "") decide("deny", `${target} is protected: it is never deleted nor rewritten.`);
    // Any remote: the one pushed to may be written as an address.
    const known = git("for-each-ref", "--format=%(refname)", "refs/remotes").split("\n").filter((r) => rules.protected.some((b) => r.endsWith(`/${b}`)));
    if (!known.length) {
      let there = "unknown";
      try { there = execFileSync("git", ["-C", dir, "ls-remote", "--heads", remote], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 8000 }).trim(); } catch { /* said below */ }
      if (there === "") continue; // a new repo: nothing on GitHub to protect yet
      decide("deny", `The guard cannot compare this push with ${target}: run \`git fetch\` first.`);
    }
    const files = [...new Set(git("-c", "core.quotePath=false", "log", "-c", "--no-renames", "--name-only", "--format=", from, "--not", ...known).split("\n").filter(Boolean))];
    const code = files.filter((f) => !rules.free.some((r) => new RegExp(r).test(f)));
    if (code.length) {
      decide("deny", `${target} takes code only from a pull request, and this push carries ${code.length} file(s) that need one: ${code.slice(0, 5).join(", ")}${code.length > 5 ? "…" : ""}. ` +
        `Push a branch and open the pull request. If the code was already merged on GitHub, run \`git fetch\` first.`);
    }
  }
}

/** `gh pr merge` where guard.json says "ask": the question for the person, or a refusal. */
function checkMerge(words, dir, rules) {
  const no = (why) => decide("deny", why);
  if (rules.merge !== "ask" || process.env.CLAUDE_CODE_REMOTE === "true") no("Merging a pull request is left to a person, after the checks and the review.");
  const how = "Write it as: gh pr merge <number> --merge --match-head-commit <the full commit the review tried>.";
  // Only what is listed here goes through: an option the guard does not know could change what is merged.
  const args = words.slice(1), rest = [];
  let sha = null;
  for (let i = 0; i < args.length; i++) {
    if (/^\d*[<>]/.test(args[i])) { if (/^\d*[<>]+$/.test(args[i])) i++; continue; }
    const [name, inline] = args[i].startsWith("--") ? args[i].split(/=(.*)/s) : [args[i]];
    if (name === "--match-head-commit") { if (sha) no(`One --match-head-commit only. ${how}`); sha = inline ?? args[++i] ?? ""; }
    else if (["--body", "-b", "--subject", "-t"].includes(name)) { if (inline === undefined) i++; }
    else if (["--merge", "-m", "--squash", "-s", "--rebase", "-r", "--delete-branch", "-d"].includes(args[i])) continue;
    else if (name.startsWith("-")) no(`${name} is not allowed here. ${how}`);
    else rest.push(args[i]);
  }
  const [, , number, ...more] = rest;
  if (rest[0] !== "pr" || rest[1] !== "merge" || !/^\d+$/.test(number ?? "") || more.length) no(`One pull request at a time, by number, with nothing else. ${how}`);
  if (!/^[0-9a-f]{40}$/.test(sha ?? "")) no(`--match-head-commit is missing or is not a full commit. ${how}`);
  const gh = (...a) => JSON.parse(execFileSync("gh", a, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000 }));
  let pull, state;
  try {
    pull = gh("pr", "view", number, "--json", "title,state,headRefOid,baseRefName,isCrossRepository,statusCheckRollup");
    state = gh("api", `repos/{owner}/{repo}/commits/${sha}/status`).statuses.find((s) => s.context === rules.review);
  } catch { no(`The guard could not ask GitHub about pull request ${number}: try again.`); }
  if (pull.state !== "OPEN") no(`Pull request ${number} is not open.`);
  if (pull.headRefOid !== sha) no(`Pull request ${number} is now at ${pull.headRefOid.slice(0, 7)}, not at ${sha.slice(0, 7)}: the review has to run again.`);
  if (state?.state !== "success") no(`The status "${rules.review}" of ${sha.slice(0, 7)} is ${state?.state ?? "missing"}: only a green pull request is merged.`);
  const checks = (pull.statusCheckRollup ?? []).map((c) => ({ name: c.name ?? c.context, result: c.state ?? (c.status === "COMPLETED" ? c.conclusion : "PENDING") }));
  const bad = checks.filter((c) => !["SUCCESS", "NEUTRAL", "SKIPPED"].includes(c.result));
  if (bad.length) no(`Not all the checks of pull request ${number} are green: ${bad.map((c) => `${c.name} ${String(c.result).toLowerCase()}`).join(", ")}.`);
  if (pull.isCrossRepository && !checks.some((c) => c.name !== rules.review && c.result === "SUCCESS")) no(`Pull request ${number} comes from a fork and no check has run on it.`);
  return { why: `Merge pull request #${number} into ${pull.baseRefName}? "${pull.title}" (${rules.review}: green, commit ${sha.slice(0, 7)}. ${state.description ?? ""})` };
}

function main() {
  const event = JSON.parse(readFileSync(0, "utf8"));
  if (event.tool_name !== "Bash") return;
  const rules = { protected: ["main"], free: [], deny: [], ask: [], review: "review", ...JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "guard.json"), "utf8")) };
  let cwd = event.cwd || process.cwd();
  let ask = null, merge = null;
  const before = [];
  for (const raw of commands(event.tool_input?.command ?? "")) {
    if (raw[0] === "cd") { cwd = path.resolve(cwd, expand(raw[1] ?? "~")); continue; }
    const { words, dir } = plain(direct(raw), cwd);
    if (!words.length) continue;
    const texts = [words.join(" "), ...(words[0] === "git" ? [] : [optionsLast(words).join(" ")])];
    const hits = (r) => texts.some((t) => new RegExp(r.match, "s").test(t));
    for (const r of [...DENY, ...rules.deny]) if (hits(r)) decide("deny", r.why);
    if (texts.some((t) => /^gh pr merge\b/.test(t))) {
      if (merge) decide("deny", "One merge at a time: each has its own question.");
      merge = checkMerge(words, dir, rules);
    }
    if (words[0] === "git" && words[1] === "push") checkPush(words, dir, rules, before);
    // `git fetch . mine:main` moves a branch too
    if (words[0] === "git") before.push(words[1] === "fetch" && words.slice(2).some((w) => w.includes(":") && !w.includes("//") && !/^[\w.-]+@[\w.-]+:/.test(w)) ? "branch" : words[1]);
    ask ??= rules.ask.find(hits) ?? null;
  }
  if (merge) decide("ask", ask ? `${merge.why} The same line also: ${ask.why}` : merge.why);
  if (ask) decide(process.env.CLAUDE_CODE_REMOTE === "true" ? "deny" : "ask", ask.why);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { main(); } catch (e) { decide("deny", `The guard could not read this command (${String(e.message).split("\n")[0]}). Run it in simpler steps, or ask the person to.`); }
}
