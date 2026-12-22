// node --test .claude/hooks/guard.test.mjs   — the guard on a repo made for the test, with the rules of this one.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(path.join(here, "guard.json"), "utf8"));
const main = config.protected[0];
// some repos let documents through, some want a pull request for everything
const docs = config.free.some((f) => new RegExp(f).test("log/2.md")) ? "pass" : "deny";
const base = realpathSync(mkdtempSync(path.join(tmpdir(), "guard-")));
const repo = path.join(base, "a repo");
const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.org", ...a], { stdio: "pipe" });
const write = (f, t) => { mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); writeFileSync(path.join(repo, f), t); git("add", "-A"); git("commit", "-qm", f); };
const run = (command, env = {}, cwd = repo) => {
  const r = spawnSync(process.execPath, [path.join(here, "guard.mjs")], { input: JSON.stringify({ tool_name: "Bash", cwd, tool_input: { command } }), encoding: "utf8", env: { ...process.env, CLAUDE_CODE_REMOTE: "", ...env } });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : "pass";
};

before(() => {
  execFileSync("git", ["init", "-q", "--bare", path.join(base, "origin.git")]);
  execFileSync("git", ["init", "-q", "-b", main, repo]);
  git("remote", "add", "origin", path.join(base, "origin.git"));
  write("log/1.md", "a");
  git("push", "-q", "origin", main);
});
after(() => rmSync(base, { recursive: true, force: true }));

test("what cannot be undone is denied, however it is written", () => {
  for (const c of ["git reset --hard", "cd /tmp && git -C . reset --hard HEAD~1", "git clean -fd", "git checkout -- a.ts", "git checkout .", "git restore a.ts", "git restore --staged --worktree a.ts",
    "git stash drop", "gh pr merge 3 --squash", "FOO=1 gh pr merge 3", "bash -c 'git reset --hard'", "gh api -X PUT repos/a/b/pulls/3/merge", "git push --force origin x", "git push -f", "git push origin +x", "git push --all",
    "gh pr -R a/b merge 3", "gh --repo a/b pr merge 3", "# the user's branch\ngit reset --hard", "echo $'it\\'s' && git reset --hard", "echo ${#PATH} && git reset --hard", "echo 'never closed\ngit push", "git reset HEAD@{1} --hard", "git checkout stash@{0} -- a.ts", "{ git reset --hard; }", "gh pr list | xargs -I{} gh pr merge {}", "git diff --name-only | xargs -n 1 git checkout --", "gh pr list | xargs -I{} sh -c 'gh pr merge {}'", "timeout 60 bash -c 'git reset --hard'", "timeout -s KILL 60 sudo git reset --hard", "gh api repos/a/b/statuses/abc -f state=success -f context=review", "gh api -XPOST repos/a/b/statuses/abc -fstate=success", "gh api repos/a/b/git/refs/heads/x -fsha=y", "gh api graphql -f query='mutation { mergeBranch(input: {}) }'", "gh api -f query='mutation { x }' graphql", "gh api graphql -F query=@m.graphql", "gh api graphql --input m.json", "gh api graphql -Fquery=@m.graphql", "cat m | xargs -I{} gh api graphql -f query={}", 'gh api graphql -f query="$(cat m.graphql)"', 'gh api graphql -f query="$Q"', "gh api graphql -f query=\"$(cat <<'EOF'\nmutation { x }\nEOF\n)\"", "timeout 60 gh pr merge 3", "/usr/bin/git reset --hard", "git --git-dir .git reset --hard", "git checkout -f", "git checkout HEAD a.ts", 'x="$(git reset --hard)"',
    "gh api graphql -f query='mutation {\n mergePullRequest(input: {}) }'", "gh api -X PATCH repos/a/b/git/refs/heads/main -f sha=x", "gh api repos/a/b/contents/a.ts -X PUT --input f"]) assert.equal(run(c), "deny", c);
});
test("the everyday commands pass", () => {
  for (const c of ["git status", "git restore --staged a.ts", "git checkout -b x", "git checkout main", "git checkout --theirs a.ts", "git clean -n", "git stash", "gh pr view 3", "gh pr create --title 'gh pr merge later'",
    "git commit -m \"no git reset --hard; git push --force\"", "git commit -F - <<'EOF'\ngit reset --hard\nEOF\ngit status", "echo 'git push --force'", "grep -r 'git clean -fd' .", "git push --force-with-lease origin mine", "git push origin mine 2>&1 | tail -3",
    "# the user's branch\ngit status", "echo a#b 'c'", "npx prettier --check .", "gh api repos/a/b/contents/a.ts", "gh api repos/a/b/commits/abc/status", "gh api graphql -f query='query($o: String!) { repository(owner: $o, name: \"b\") { id } }' -f o=\"$O\"", "git checkout -b y origin/z", "timeout 5 git status"]) assert.equal(run(c), "pass", c);
});
test("only what is free goes straight to a protected branch", () => {
  write("log/2.md", "b");
  assert.equal(run("git push"), docs);
  assert.equal(run(`git push origin ${main}`), docs);
  write("src/app.ts", "c");
  for (const c of ["git push", `git push -u origin ${main}`, "git push origin HEAD", `git push origin HEAD:${main}`, `git push origin HEAD:refs/heads/${main}`]) assert.equal(run(c), "deny", c);
  assert.equal(run(`cd "${repo}" && git push`, {}, base), "deny");
  assert.equal(run(`git -C "${repo}" push`, {}, base), "deny");
  for (const c of [`# it's the last one\ngit push origin ${main}`, 'git push -u origin "$(git branch --show-current)"', 'git push origin "$BRANCH"', "git push origin ${BRANCH}", `git push "${path.join(base, "origin.git")}" HEAD:${main}`]) assert.equal(run(c), "deny", c);
  // the line has not run yet: its own commits and its own branch are not there to be seen
  for (const c of [`git add -A && git commit -m x && git push origin ${main}`, "git commit -am x && git push", "git checkout mine && git push", `git checkout ${main} && git merge mine && git push`, `git push origin HEAD:heads/${main}`, "git push origin @", "git push origin 'refs/heads/*'", "git push origin :", `git fetch . mine:${main} && git push origin ${main}`, `git fetch . @:${main} && git push origin ${main}`, `git push origin HEAD@{0}:${main}`, `git push origin HEAD:{${main},x}`, `git push origin {${main},x}`, `git push origin ${main}>/dev/null`, "git push origin </dev/null", `echo ${main} | xargs git -C . push origin`, `echo ${main} | xargs /usr/bin/git push origin`, `echo ${main} | xargs git push origin`]) assert.equal(run(c), "deny", c);
  for (const c of ["git commit -am x && git push origin mine", "git checkout -b mine && git push -u origin mine"]) assert.equal(run(c), "pass", c);
  assert.equal(run("git push origin HEAD:mine"), "pass");
  assert.equal(run(`git push origin --delete ${main}`), "deny");
  // merged on GitHub and fetched: nothing left to review
  git("push", "-q", "origin", main);
  // a file moved into a free folder has left the one it was in
  mkdirSync(path.join(repo, "log"), { recursive: true });
  git("mv", "src/app.ts", "log/app.ts"); git("commit", "-qm", "moved");
  assert.equal(run("git push"), "deny");
  git("push", "-q", "origin", main);
  assert.equal(run("git push"), "pass");
  write("log/3.md", "d");
  assert.equal(run("git push"), docs);
});
test("a repo with nothing on GitHub yet takes its first push; one never fetched does not", () => {
  const fresh = path.join(base, "fresh");
  execFileSync("git", ["init", "-q", "--bare", path.join(base, "empty.git")]);
  execFileSync("git", ["init", "-q", "-b", main, fresh]);
  execFileSync("git", ["-C", fresh, "-c", "user.name=t", "-c", "user.email=t@example.org", "commit", "-q", "--allow-empty", "-m", "x"]);
  execFileSync("git", ["-C", fresh, "remote", "add", "origin", path.join(base, "empty.git")]);
  execFileSync("git", ["-C", fresh, "remote", "add", "other", path.join(base, "origin.git")]);
  assert.equal(run(`git push -u origin ${main}`, {}, fresh), "pass");
  assert.equal(run(`git push other ${main}`, {}, fresh), "deny");
});
test("where the repo allows it, a merge asks a person, and only for the reviewed commit with a green review", () => {
  const dir = path.join(base, "merge"), bin = path.join(base, "bin"), sha = "a".repeat(40), old = "b".repeat(40);
  mkdirSync(dir); mkdirSync(bin);
  copyFileSync(path.join(here, "guard.mjs"), path.join(dir, "guard.mjs"));
  writeFileSync(path.join(dir, "guard.json"), JSON.stringify({ protected: [main], merge: "ask", review: "check-up", checks: ["ci"] }));
  // a GitHub made up for the test: 7 is green, 8 red, 9 not reviewed, 10 closed
  writeFileSync(path.join(bin, "gh"), `#!/usr/bin/env node
const a = process.argv.slice(2), sha = { 7: "${sha}", 8: "c".repeat(40), 9: "d".repeat(40), 10: "${sha}", 11: "${sha}", 12: "${sha}", 13: "${sha}" };
// 11 has a red check, 12 one still running, 13 never ran it
if (a[0] === "pr") console.log(JSON.stringify({ title: "North", state: a[2] === "10" ? "MERGED" : "OPEN", headRefOid: sha[a[2]], baseRefName: "${main}", statusCheckRollup: [{ context: "check-up", state: "SUCCESS" }, ...(a[2] === "13" ? [] : [{ name: "ci", status: a[2] === "12" ? "IN_PROGRESS" : "COMPLETED", conclusion: a[2] === "11" ? "FAILURE" : a[2] === "12" ? "" : "SUCCESS" }, { name: "preview", status: "COMPLETED", conclusion: "SKIPPED" }])] }));
else console.log(JSON.stringify({ statuses: a[1].includes("ddd") ? [] : [{ context: "other", state: "success" }, { context: "check-up", state: a[1].includes("ccc") ? "failure" : "success" }] }));
`);
  chmodSync(path.join(bin, "gh"), 0o755);
  const ask = (command, env = {}) => {
    const r = spawnSync(process.execPath, [path.join(dir, "guard.mjs")], { input: JSON.stringify({ tool_name: "Bash", cwd: repo, tool_input: { command } }), encoding: "utf8", env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, CLAUDE_CODE_REMOTE: "", ...env } });
    return JSON.parse(r.stdout).hookSpecificOutput;
  };
  const good = `gh pr merge 7 --merge --match-head-commit ${sha}`;
  const answer = ask(good);
  assert.equal(answer.permissionDecision, "ask");
  assert.match(answer.permissionDecisionReason, /#7 .*North/);
  for (const c of [`${good} --delete-branch`, `gh pr merge 7 --match-head-commit=${sha} --squash`]) assert.equal(ask(c).permissionDecision, "ask", c);
  assert.equal(ask(good, { CLAUDE_CODE_REMOTE: "true" }).permissionDecision, "deny");
  for (const c of ["gh pr merge 7 --merge", `gh pr merge 7 --match-head-commit ${old}`, `gh pr merge 7 --match-head-commit aaaaaaa`, `gh pr merge 8 --match-head-commit ${"c".repeat(40)}`, `gh pr merge 9 --match-head-commit ${"d".repeat(40)}`,
    `gh pr merge 10 --match-head-commit ${sha}`, `gh pr merge --match-head-commit ${sha}`, `${good} --auto`, `${good} --admin`, `${good} 2>&1 --admin`, `${good} --subject $(echo x) --admin`, `cd . && ${good}`, `echo --admin | xargs ${good}`, `${good} --{admin,squash}`, `${good} "-$X"`, `gh pr merge 7 -sRa/b --match-head-commit ${sha}`, `${good} --match-head-commit ${old}`, `gh pr merge 11 --match-head-commit ${sha}`, `gh pr merge 12 --match-head-commit ${sha}`, `gh pr merge 13 --match-head-commit ${sha}`, `gh pr merge -R a/b 7 --match-head-commit ${sha}`, `gh -R a/b pr merge 7 --match-head-commit ${sha}`, `${good} && ${good}`, `echo 7 | xargs gh pr merge --match-head-commit ${sha}`,
    "gh api -X PUT repos/a/b/pulls/7/merge"]) assert.equal(ask(c).permissionDecision, "deny", c);
});
test("the rules of this repo are valid, and what asks here is denied in the cloud", () => {
  const rules = JSON.parse(readFileSync(path.join(here, "guard.json"), "utf8"));
  for (const r of [...rules.deny, ...rules.ask]) {
    new RegExp(r.match);
    assert.ok(r.why && r.example, r.match);
    const local = rules.ask.includes(r) ? "ask" : "deny";
    for (const e of [r.example].flat()) {
      assert.equal(run(e), local, e);
      assert.equal(run(e, { CLAUDE_CODE_REMOTE: "true" }), "deny", e);
    }
  }
});
