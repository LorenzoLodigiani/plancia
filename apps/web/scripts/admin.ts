/**
 * Administration from the backend: sign-up is off, users and access are created from here.
 *
 *   npm run admin -w @plancia/web -- link <name> <owner/repo> <email> [branch]
 *   npm run admin -w @plancia/web -- create-workspace <name> <owner/repo> [branch]
 *   npm run admin -w @plancia/web -- create-user <email> <name> [--admin]
 *   npm run admin -w @plancia/web -- grant-access <email> <owner/repo>
 *   npm run admin -w @plancia/web -- create-token <owner/repo> [name]
 *   npm run admin -w @plancia/web -- revoke-token <owner/repo>
 *   npm run admin -w @plancia/web -- create-personal-token <email> [name]
 *   npm run admin -w @plancia/web -- revoke-personal-token <email>
 *   npm run admin -w @plancia/web -- delete-workspace <owner/repo> --yes
 *   npm run admin -w @plancia/web -- list
 *   npm run admin -w @plancia/web -- usage [days]
 *
 * `link` does create-workspace and grant-access in one go, then says how to install the GitHub App.
 * A repo linked on more than one branch is named `owner/repo@branch` in the other commands.
 * It reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from apps/web/.env.local.
 */
import { randomBytes } from "node:crypto";
import { PERSONAL_PREFIX } from "../lib/personal";
import { hashToken } from "../lib/receive";
import { serviceClient } from "../lib/supabase-service";

const db = serviceClient();
const [command, ...args] = process.argv.slice(2);

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}
const ok = <T>(r: { data: T; error: { message: string } | null }): T => (r.error ? fail(r.error.message) : r.data);

interface WorkspaceRow {
  id: string;
  name: string;
}

/**
 * The workspace of `owner/repo`, or of `owner/repo@branch` when the same repo is linked on several branches
 * (one workspace each): without the branch, more than one is an error that lists them.
 */
async function findWorkspace(ref: string): Promise<WorkspaceRow | null> {
  const at = ref.lastIndexOf("@");
  const [repo, branch] = at > 0 ? [ref.slice(0, at), ref.slice(at + 1)] : [ref, null];
  let q = db.from("workspace").select("id, name, branch").eq("repo", repo);
  if (branch) q = q.eq("branch", branch);
  const rows = ok(await q) as (WorkspaceRow & { branch: string })[];
  if (rows.length > 1) fail(`${repo} is linked on ${rows.length} branches (${rows.map((r) => r.branch).join(", ")}): write ${repo}@<branch>`);
  return rows[0] ?? null;
}

async function workspace(repo: string): Promise<WorkspaceRow> {
  return (await findWorkspace(repo)) ?? fail(`no workspace for ${repo}`);
}

async function createWorkspace(name: string, repo: string, branch: string): Promise<WorkspaceRow> {
  const ws = ok(await db.from("workspace").insert({ name, repo, branch }).select("id, name").single()) as WorkspaceRow;
  console.log(`workspace ${name} created (${ws.id})`);
  return ws;
}

async function userId(email: string): Promise<string> {
  // Few users per instance: one page is enough.
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) fail(error.message);
  const found = data.users.find((u) => u.email?.toLowerCase() === email.trim().toLowerCase());
  return found?.id ?? fail(`no user with email ${email}. Users: ${data.users.map((u) => u.email).join(", ")}`);
}

async function grantAccess(email: string, ws: WorkspaceRow): Promise<void> {
  const id = await userId(email);
  ok(await db.from("access").upsert({ workspace_id: ws.id, user_id: id }));
  // The row is read back: the success message must tell the truth.
  const row = ok(await db.from("access").select("user_id").eq("workspace_id", ws.id).eq("user_id", id).maybeSingle());
  if (!row) fail(`access not recorded for ${email} on ${ws.name}`);
  console.log(`${email} has access to ${ws.name}`);
}

async function createToken(ws: WorkspaceRow, name: string | null): Promise<string> {
  const token = `plc_${randomBytes(32).toString("base64url")}`;
  ok(await db.from("indexing_token").insert({ workspace_id: ws.id, hash: hashToken(token), name }));
  return token;
}

switch (command) {
  case "link": {
    const [name, repo, email, branch = "main"] = args;
    if (!name || !repo || !email) fail("usage: link <name> <owner/repo> <email> [branch]");
    const ws = (await findWorkspace(`${repo}@${branch}`)) ?? (await createWorkspace(name, repo, branch));
    await grantAccess(email, ws);
    console.log(`\nNow install the GitHub App on ${repo} and press "Index now" at <address of this Plancia>/setup/github.`);
    console.log("From then on every push to the branch is indexed.");
    break;
  }
  case "create-workspace": {
    const [name, repo, branch = "main"] = args;
    if (!name || !repo) fail("usage: create-workspace <name> <owner/repo> [branch]");
    await createWorkspace(name, repo, branch);
    break;
  }
  case "create-user": {
    const [email, name] = args;
    if (!email || !name) fail("usage: create-user <email> <name> [--admin]");
    const password = randomBytes(15).toString("base64url");
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) fail(error.message);
    ok(await db.from("profile").insert({ user_id: data.user!.id, name, git_email: email, is_admin: args.includes("--admin") }));
    console.log(`user ${email} created. Initial password (shown only now): ${password}`);
    break;
  }
  case "grant-access": {
    const [email, repo] = args;
    if (!email || !repo) fail("usage: grant-access <email> <owner/repo>");
    await grantAccess(email, await workspace(repo));
    break;
  }
  case "create-token": {
    const [repo, name = null] = args;
    if (!repo) fail("usage: create-token <owner/repo> [name]");
    const ws = await workspace(repo);
    const token = await createToken(ws, name);
    console.log(`Token for ${ws.name}, for plancia publish from a repo not on GitHub (shown only now; give it as PLANCIA_TOKEN, never on the command line):\n${token}`);
    break;
  }
  case "delete-workspace": {
    // Removes the workspace and, by cascade, its index, accesses and tokens. The repo is not touched.
    const [repo, confirm] = args;
    if (!repo) fail("usage: delete-workspace <owner/repo[@branch]> --yes");
    const ws = await workspace(repo);
    if (confirm !== "--yes") fail(`this deletes ${ws.name} and its index from this Plancia (the repo stays as it is): run it again with --yes`);
    ok(await db.from("workspace").delete().eq("id", ws.id));
    console.log(`workspace ${ws.name} deleted`);
    break;
  }
  case "revoke-token": {
    const [repo] = args;
    if (!repo) fail("usage: revoke-token <owner/repo>");
    const ws = await workspace(repo);
    ok(await db.from("indexing_token").update({ revoked_at: new Date().toISOString() }).eq("workspace_id", ws.id).is("revoked_at", null));
    console.log(`tokens of ${ws.name} revoked`);
    break;
  }
  case "create-personal-token": {
    // A user's token for reading the overview of their projects from the command line (GET /api/overview).
    const [email, name = null] = args;
    if (!email) fail("usage: create-personal-token <email> [name]");
    const id = await userId(email);
    const token = `${PERSONAL_PREFIX}${randomBytes(32).toString("base64url")}`;
    ok(await db.from("personal_token").insert({ user_id: id, hash: hashToken(token), name }));
    console.log(`Personal token for ${email}: it reads the overview of the projects they have access to, and nothing else (shown only now).`);
    console.log(`Save it with the address of this Plancia in ~/.config/plancia/account.json, or give it as PLANCIA_PERSONAL_TOKEN:\n${token}`);
    break;
  }
  case "revoke-personal-token": {
    const [email] = args;
    if (!email) fail("usage: revoke-personal-token <email>");
    const id = await userId(email);
    ok(await db.from("personal_token").update({ revoked_at: new Date().toISOString() }).eq("user_id", id).is("revoked_at", null));
    console.log(`personal tokens of ${email} revoked`);
    break;
  }
  case "list": {
    interface Row {
      name: string;
      repo: string;
      branch: string;
      indexing: { received_at: string; documents: number; items: number; relations: number }[] | null;
    }
    const rows = (ok(await db.from("workspace").select("name, repo, branch, indexing(received_at, documents, items, relations)").order("name")) ?? []) as Row[];
    for (const w of rows) {
      const latest = [...(w.indexing ?? [])].sort((a, b) => b.received_at.localeCompare(a.received_at))[0];
      console.log(`${w.name}  ${w.repo}@${w.branch}  ${latest ? `last indexed ${latest.received_at}: ${latest.documents} documents, ${latest.items} items` : "never indexed"}`);
    }
    break;
  }
  case "usage": {
    // On how many days each user opened Plancia: the measure for "is it used?".
    const days = Number(args[0] ?? 14);
    if (!Number.isInteger(days) || days < 1) fail("usage: usage [days]");
    const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
    interface Visit {
      user_id: string;
      workspace_id: string | null;
      day: string;
      views: number;
    }
    const visits = (ok(await db.from("visit").select("user_id, workspace_id, day, views").gte("day", since)) ?? []) as Visit[];
    const profiles = (ok(await db.from("profile").select("user_id, name")) ?? []) as { user_id: string; name: string }[];
    const workspaces = (ok(await db.from("workspace").select("id, name")) ?? []) as WorkspaceRow[];
    console.log(`Last ${days} days (since ${since}, UTC days)`);
    if (profiles.length === 0) console.log("no users");
    for (const p of profiles) {
      const mine = visits.filter((v) => v.user_id === p.user_id);
      const daysOpened = new Set(mine.map((v) => v.day)).size;
      console.log(`${p.name}: opened on ${daysOpened} of ${days} days, ${mine.reduce((n, v) => n + v.views, 0)} entries`);
      for (const w of [null, ...workspaces]) {
        const rows = mine.filter((v) => v.workspace_id === (w?.id ?? null));
        if (rows.length) console.log(`  ${w?.name ?? "(all projects)"}: ${rows.length} days, ${rows.reduce((n, v) => n + v.views, 0)} entries`);
      }
    }
    break;
  }
  default:
    fail("commands: link, create-workspace, create-user, grant-access, create-token, revoke-token, create-personal-token, revoke-personal-token, delete-workspace, list, usage");
}
