#!/usr/bin/env node
// PreToolUse hook on Bash: stops what cannot be undone and keeps unreviewed code off the protected branches.
// The rules of this repo are in guard.json, next to this file:
//   protected  branches that take code only from a pull request
//   free       paths that may be pushed there directly (documents, log), as regular expressions
//   deny       [{ match, why }]  commands never run by the agent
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
  { match: "^gh pr merge\\b", why: "Merging a pull request is left to a person, after the checks and the review." },
  { match: "^gh api\\b.*(/merges?\\b|mergePullRequest)", why: "Merging a pull request is left to a person, after the checks and the review." },
  { match: "^gh (repo|release) delete\\b", why: "This cannot be undone." },
  { match: "^git reset\\b.*--hard\\b", why: "It throws away uncommitted work. Commit or stash first, or ask the person to run it." },
  { match: "^git clean\\b(?!.*(\\s-\\w*n|--dry-run))", why: "It deletes files git does not keep. `git clean -n` lists them." },
  { match: "^git checkout\\b(?!.*--(ours|theirs)).*\\s(--|\\.)(\\s|$)", why: "It throws away uncommitted changes to files." },
  { match: "^git restore\\b(?!.*(--staged|\\s-S\\b)(?!.*(--worktree|\\s-W\\b)))", why: "It throws away uncommitted changes to files. `git restore --staged` is fine." },
  { match: "^git stash (drop|clear)\\b", why: "It deletes stashed work." },
];

/** The simple commands of a shell line, without heredoc bodies; quoted text stays in one piece. `sh -c` is opened. */
export function commands(line) {
  const text = line.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|\)|$)/g, "$3\n");
  const out = [];
  let words = [], word = null, i = 0;
  const endWord = () => { if (word !== null) words.push(word); word = null; };
  const end = () => { endWord(); if (words.length) out.push(words); words = []; };
  while (i < text.length) {
    const c = text[i];
    if (c === "'" || c === '"') {
      let j = i + 1, q = "";
      while (j < text.length && text[j] !== c) { if (c === '"' && text[j] === "\\") j++; q += text[j++] ?? ""; }
      word = (word ?? "") + q; i = j + 1;
    } else if (c === "\\") { if (text[i + 1] !== "\n") word = (word ?? "") + (text[i + 1] ?? ""); i += 2; }
    else if (/[;&|\n(){}`]/.test(c)) { end(); i++; }
    else if (/\s/.test(c)) { endWord(); i++; }
    else { word = (word ?? "") + c; i++; }
  }
  end();
  return out.flatMap((w) => {
    // VAR=x, env, sudo, command, time and the shell's keywords come before the real command.
    while (w.length && (/^\w+=/.test(w[0]) || /^(env|sudo|command|exec|time|nohup|then|do|else|if|while|!|\$)$/.test(w[0]))) w = w.slice(1);
    if (/^(.*\/)?(ba|z|da)?sh$/.test(w[0] ?? "") && /^-\w*c$/.test(w[1] ?? "")) return commands(w[2] ?? "");
    return w.length ? [w] : [];
  });
}

/** `git -C <dir> -c k=v push` as `git push`, with the folder it runs in. */
function plain(words, cwd) {
  if (words[0] !== "git") return { words, dir: cwd };
  let dir = cwd, i = 1;
  while (i < words.length && words[i].startsWith("-")) {
    if (words[i] === "-C") dir = path.resolve(cwd, expand(words[i + 1] ?? "."));
    i += words[i] === "-C" || words[i] === "-c" ? 2 : 1;
  }
  return { words: ["git", ...words.slice(i)], dir };
}
const expand = (p) => p.replace(/^~(?=\/|$)|^\$HOME\b|^\$\{HOME\}/, homedir());

function checkPush(words, dir, rules) {
  const git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).trim();
  const args = words.slice(2);
  if (args.some((a) => a === "--dry-run" || /^-\w*n\w*$/.test(a))) return;
  const refs = [];
  for (let i = 0; i < args.length; i++) {
    if (["-o", "--push-option", "--repo", "--receive-pack", "--exec"].includes(args[i])) i++;
    else if (/^\d*>/.test(args[i])) { if (/^\d*>+$/.test(args[i])) i++; }
    else if (!args[i].startsWith("-")) refs.push(args[i]);
  }
  const force = args.some((a) => a === "--force" || /^-\w*f\w*$/.test(a));
  const lease = args.some((a) => a.startsWith("--force-with-lease"));
  const remove = args.some((a) => a === "--delete" || /^-\w*d\w*$/.test(a));
  if (force || refs.some((r) => r.startsWith("+"))) decide("deny", "A forced push can erase commits on GitHub. On a branch of your own, use --force-with-lease.");
  if (args.some((a) => a === "--all" || a === "--mirror" || a === "--branches")) decide("deny", "Push one branch at a time, by name.");
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  const remote = refs[0] ?? "origin";
  const specs = refs.length > 1 ? refs.slice(1) : [branch];
  for (const spec of specs) {
    const [from, to = from] = spec.split(":");
    const target = (to === "HEAD" ? branch : to).replace(/^refs\/heads\//, "");
    if (!rules.protected.includes(target)) continue;
    if (remove || lease || from === "") decide("deny", `${target} is protected: it is never deleted nor rewritten.`);
    const known = rules.protected.map((b) => `refs/remotes/${remote}/${b}`).filter((r) => { try { git("rev-parse", "--verify", "--quiet", r); return true; } catch { return false; } });
    if (!known.length) continue; // a new repo: nothing on GitHub to protect yet
    const files = [...new Set(git("-c", "core.quotePath=false", "log", "-c", "--name-only", "--format=", from, "--not", ...known).split("\n").filter(Boolean))];
    const code = files.filter((f) => !rules.free.some((r) => new RegExp(r).test(f)));
    if (code.length) {
      decide("deny", `${target} takes code only from a pull request, and this push carries ${code.length} file(s) that need one: ${code.slice(0, 5).join(", ")}${code.length > 5 ? "…" : ""}. ` +
        `Push a branch and open the pull request. If the code was already merged on GitHub, run \`git fetch\` first.`);
    }
  }
}

function main() {
  const event = JSON.parse(readFileSync(0, "utf8"));
  if (event.tool_name !== "Bash") return;
  const rules = { protected: ["main"], free: [], deny: [], ask: [], ...JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "guard.json"), "utf8")) };
  let cwd = event.cwd || process.cwd();
  let ask = null;
  for (const raw of commands(event.tool_input?.command ?? "")) {
    if (raw[0] === "cd") { cwd = path.resolve(cwd, expand(raw[1] ?? "~")); continue; }
    const { words, dir } = plain(raw, cwd);
    const text = words.join(" ");
    for (const r of [...DENY, ...rules.deny]) if (new RegExp(r.match).test(text)) decide("deny", r.why);
    if (words[0] === "git" && words[1] === "push") checkPush(words, dir, rules);
    ask ??= rules.ask.find((r) => new RegExp(r.match).test(text)) ?? null;
  }
  if (ask) decide(process.env.CLAUDE_CODE_REMOTE === "true" ? "deny" : "ask", ask.why);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { main(); } catch (e) { decide("deny", `The guard could not read this command (${String(e.message).split("\n")[0]}). Run it in simpler steps, or ask the person to.`); }
}
