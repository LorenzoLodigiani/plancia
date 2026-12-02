import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { PGlite } from "@electric-sql/pglite";
import { buildIndex, parseSchema, pruner, type Index } from "@plancia/core";
import { localSource } from "@plancia/core/local";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { answerOverview } from "../lib/personal";
import { hashToken, receiveIndex, type Store } from "../lib/receive";

/**
 * The real migrations, on Postgres in WebAssembly. Of Supabase only the minimum is simulated:
 * the anon/authenticated/service_role roles, auth.users and auth.uid().
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = path.resolve(HERE, "../../../supabase/migrations");
const DEMO = path.resolve(HERE, "../../../examples/demo");

const FAKE_SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
`;
// Like new Supabase projects: usage of the schema, no privileges on the tables. Grants must come from the migrations.
const PRIVILEGES = `grant usage on schema public to anon, authenticated, service_role;`;

const USER_A = "00000000-0000-0000-0000-00000000000a";
const USER_B = "00000000-0000-0000-0000-00000000000b";

let db: PGlite;
let index: Index;
let ws1: string;
let ws2: string;

/** Runs as a role (and a user), then goes back to superuser. */
async function as<T>(role: string, user: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user ?? ""]);
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

const pgliteStore: Store = {
  verifyToken: (hash) =>
    as("service_role", null, async () => (await db.query<{ ws: string | null }>("select public.verify_token($1) as ws", [hash])).rows[0]!.ws),
  replaceIndex: (workspace, ix, commit, duration) =>
    as("service_role", null, async () => {
      const r = await db.query<{ id: number }>("select public.replace_index($1, $2, $3, $4) as id", [workspace, JSON.stringify(ix), commit, duration]);
      return Number(r.rows[0]!.id);
    }),
};

const count = async (table: string, ws: string) =>
  Number((await db.query<{ n: number }>(`select count(*)::int as n from public.${table} where workspace_id = $1`, [ws])).rows[0]!.n);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(FAKE_SUPABASE);
  await db.exec(PRIVILEGES);
  for (const f of (await readdir(MIGRATIONS)).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile(path.join(MIGRATIONS, f), "utf8"));
  }

  const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  index = await buildIndex(localSource(DEMO, pruner(schema)), schema);
}, 30_000);

beforeEach(async () => {
  await db.exec("truncate public.workspace, auth.users cascade");
  await db.query("insert into auth.users (id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')", [USER_A, USER_B]);
  const r = await db.query<{ id: string }>("insert into public.workspace (name, repo) values ('One', 'example/one'), ('Two', 'example/two') returning id");
  [ws1, ws2] = r.rows.map((x) => x.id) as [string, string];
  await db.query("insert into public.access (workspace_id, user_id) values ($1, $2)", [ws1, USER_A]);
  await db.query("insert into public.indexing_token (workspace_id, hash) values ($1, $2)", [ws1, hashToken("plc_good")]);
  await db.query("insert into public.indexing_token (workspace_id, hash, revoked_at) values ($1, $2, now())", [ws1, hashToken("plc_revoked")]);
});

const send = (body: unknown, token?: string, gzip = true) =>
  receiveIndex(
    new Request("http://localhost/api/index", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: gzip ? gzipSync(JSON.stringify(body)) : JSON.stringify(body),
    }),
    pgliteStore,
  );

describe("receiving the index", () => {
  it("saves the compressed index of the token's workspace", async () => {
    const r = await send({ index, commit: "abc123", durationMs: 42 }, "plc_good");
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ documents: index.documents.length, items: index.items.length, relations: index.relations.length });
    expect(await count("document", ws1)).toBe(index.documents.length);
    expect(await count("item", ws1)).toBe(index.items.length);
    expect(await count("relation", ws1)).toBe(index.relations.length);
    expect(await count("document", ws2)).toBe(0);

    const ix = await db.query<{ commit_sha: string; duration_ms: number }>("select commit_sha, duration_ms from public.indexing");
    expect(ix.rows).toEqual([{ commit_sha: "abc123", duration_ms: 42 }]);
    const t = await db.query("select 1 from public.indexing_token where used_at is not null");
    expect(t.rows).toHaveLength(1);
  });

  it("replaces the index instead of adding to it", async () => {
    await send({ index }, "plc_good");
    const smaller: Index = { ...index, documents: index.documents.slice(0, 2), items: [], relations: [] };
    expect((await send({ index: smaller }, "plc_good", false)).status).toBe(200);
    expect(await count("document", ws1)).toBe(2);
    expect(await count("item", ws1)).toBe(0);
    expect(await count("indexing", ws1)).toBe(2);
  });

  it("clears the failure of an earlier push once a push is indexed", async () => {
    await db.query("update public.workspace set index_error = 'schema broken', index_error_commit = 'c0' where id = $1", [ws1]);
    await pgliteStore.replaceIndex(ws1, { ...index, documents: [], items: [], relations: [] }, "c1", null);
    const r = await db.query<{ index_error: string | null }>("select index_error from public.workspace where id = $1", [ws1]);
    expect(r.rows[0]!.index_error).toBeNull();
  });

  it("keeps only the last 20 indexing runs of a workspace", async () => {
    const tiny: Index = { ...index, documents: [], items: [], relations: [] };
    for (let i = 0; i < 23; i++) await pgliteStore.replaceIndex(ws1, tiny, `c${i}`, null);
    expect(await count("indexing", ws1)).toBe(20);
    const latest = await db.query<{ commit_sha: string }>("select commit_sha from public.indexing where workspace_id = $1 order by id desc limit 1", [ws1]);
    expect(latest.rows[0]!.commit_sha).toBe("c22");
  });

  it("keeps the items' fields", async () => {
    await send({ index }, "plc_good");
    const r = await db.query<{ status: string; fields: Record<string, string>; end_line: number }>(
      "select status, fields, end_line from public.item where workspace_id = $1 and key = 'task:T1'",
      [ws1],
    );
    expect(r.rows[0]).toMatchObject({ status: "in progress", fields: { owner: "Marta" }, end_line: 9 });
  });

  it("refuses missing, wrong or revoked tokens, and invalid bodies, without leaking details", async () => {
    expect((await send({ index })).status).toBe(401);
    expect((await send({ index }, "plc_wrong")).status).toBe(401);
    expect((await send({ index }, "plc_revoked")).status).toBe(401);
    expect((await send({ index: { documents: [] } }, "plc_good")).status).toBe(400);
    const badItem = await send({ index: { ...index, items: [{ key: "x" }] } }, "plc_good");
    expect([badItem.status, await badItem.json()]).toEqual([400, { error: "invalid item" }]);
    const badKind = await send({ index: { ...index, relations: [{ ...index.relations[0], kind: "drop table" }] } }, "plc_good");
    expect(badKind.status).toBe(400);
    expect(await count("indexing", ws1)).toBe(0);
  });
});

describe("commits and views", () => {
  const recent = new Date(Date.now() - 3_600_000).toISOString();
  const old = new Date(Date.now() - 120 * 86_400_000).toISOString();
  // A function: the index is loaded in beforeAll, after the describe has been read.
  const withCommits = (): Index => ({
    ...index,
    commits: [
      { sha: "a".repeat(40), author: "Marta Rossi", date: recent, message: "Van: quotes", files: ["work/todo.md"] },
      { sha: "b".repeat(40), author: "Luca", date: old, message: "Old", files: [] },
    ],
  });

  it("keeps the commits of the last 90 days, without duplicates, and saves views, labels and sections", async () => {
    await send({ index: withCommits() }, "plc_good");
    await send({ index: withCommits() }, "plc_good");
    const c = await db.query<{ message: string; files: string[] }>("select message, files from public.commit_log where workspace_id = $1", [ws1]);
    expect(c.rows).toEqual([{ message: "Van: quotes", files: ["work/todo.md"] }]);
    const v = await db.query<{ views: unknown[] }>("select views from public.indexing where workspace_id = $1 order by id desc limit 1", [ws1]);
    expect(v.rows[0]!.views).toEqual(index.views);
    expect(index.views.map((x) => x.name)).toEqual(["Suppliers", "Work", "Product roadmap", "Contacts", "Customers", "Sources"]);
    const e = await db.query<{ labels: unknown }>("select labels from public.indexing where workspace_id = $1 order by id desc limit 1", [ws1]);
    expect(e.rows[0]!.labels).toEqual(index.labels);
    const s = await db.query<{ section: string | null }>("select section from public.item where workspace_id = $1 and key = 'product-step:2.1'", [ws1]);
    expect(s.rows[0]!.section).toBe("Van");
    const a = await db.query<{ elsewhere: { path: string }[] }>("select elsewhere from public.item where workspace_id = $1 and key = 'contact:giulia-bianchi-fast-pedals'", [ws1]);
    expect(a.rows[0]!.elsewhere.map((x) => x.path)).toEqual(["contacts/sponsors.md"]);
  });

  it("saves category, roles and summary for the overview", async () => {
    await send({ index }, "plc_good");
    const r = await db.query<{ category: string | null; roles: unknown; summary: unknown }>(
      "select category, roles, summary from public.indexing where workspace_id = $1 order by id desc limit 1",
      [ws1],
    );
    expect(r.rows[0]).toEqual({ category: "business", roles: index.roles, summary: index.summary });
  });

  it("an index without summary is saved all the same", async () => {
    const { summary: _s, category: _c, roles: _r, ...bare } = index;
    await send({ index: bare }, "plc_good");
    const r = await db.query<{ category: string | null; roles: unknown; summary: unknown }>(
      "select category, roles, summary from public.indexing where workspace_id = $1 order by id desc limit 1",
      [ws1],
    );
    expect(r.rows[0]).toEqual({ category: null, roles: {}, summary: null });
  });

  it("commits are readable only with access to the workspace", async () => {
    await send({ index: withCommits() }, "plc_good");
    const a = await as("authenticated", USER_A, async () => (await db.query("select 1 from public.commit_log")).rows.length);
    const b = await as("authenticated", USER_B, async () => (await db.query("select 1 from public.commit_log")).rows.length);
    expect([a, b]).toEqual([1, 0]);
  });
});

describe("access per workspace (RLS)", () => {
  beforeEach(async () => {
    await send({ index }, "plc_good");
    await pgliteStore.replaceIndex(ws2, index, null, null);
  });

  it("a user reads only the workspaces they have access to", async () => {
    const seen = await as("authenticated", USER_A, async () => ({
      workspaces: (await db.query<{ name: string }>("select name from public.workspace")).rows.map((r) => r.name),
      documents: new Set((await db.query<{ workspace_id: string }>("select workspace_id from public.document")).rows.map((r) => r.workspace_id)),
    }));
    expect(seen.workspaces).toEqual(["One"]);
    expect([...seen.documents]).toEqual([ws1]);
  });

  it("someone without access sees nothing, nor does an anonymous user", async () => {
    const b = await as("authenticated", USER_B, async () => (await db.query("select 1 from public.item")).rows.length);
    expect(b).toBe(0);
    await as("anon", null, async () => {
      await expect(db.query("select 1 from public.document")).rejects.toThrow(/permission denied/);
    });
  });

  it("no user reads the tokens or writes to the index", async () => {
    await as("authenticated", USER_A, async () => {
      await expect(db.query("select 1 from public.indexing_token")).rejects.toThrow(/permission denied/);
      await expect(db.query("delete from public.document")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.replace_index($1, '{}'::jsonb)", [ws1])).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.verify_token('x')")).rejects.toThrow(/permission denied/);
    });
    expect(await count("document", ws1)).toBe(index.documents.length);
  });
});

describe("status kinds and index format", () => {
  it("saves what each status means, as the indexer decided it", async () => {
    expect((await send({ index }, "plc_good")).status).toBe(200);
    const rows = (await db.query<{ key: string; kind: string | null }>("select key, kind from public.item where workspace_id = $1", [ws1])).rows;
    const kind = (key: string) => rows.find((r) => r.key === key)?.kind;
    expect(kind("task:T1")).toBe("inProgress");
    // "quote" is one of the project's own words (status_words in the demo schema).
    expect(kind("customer:central-cafe")).toBe("inProgress");
    expect(rows.filter((r) => r.kind === null).length).toBeGreaterThan(0);
  });

  it("refuses an index in a format it does not know, saying why, and accepts one without a format", async () => {
    const newer = await send({ index: { ...index, format: 99 } }, "plc_good");
    expect(newer.status).toBe(400);
    expect(((await newer.json()) as { error: string }).error).toMatch(/format 99 not supported/);
    const { format: _f, ...older } = index;
    expect((await send({ index: older }, "plc_good")).status).toBe(200);
  });

  it("refuses an item with a kind that does not exist", async () => {
    const items = [{ ...index.items[0]!, kind: "finished" }, ...index.items.slice(1)];
    expect((await send({ index: { ...index, items } }, "plc_good")).status).toBe(400);
  });
});

describe("visits", () => {
  const visit = (user: string, ws: string | null) => as("service_role", null, () => db.query("select public.record_visit($1, $2)", [user, ws]));

  it("counts one row per user, day and workspace, and the overview apart", async () => {
    await visit(USER_A, ws1);
    await visit(USER_A, ws1);
    await visit(USER_A, null);
    await visit(USER_A, null);
    await visit(USER_B, ws1);
    const rows = (await db.query<{ user_id: string; workspace_id: string | null; views: number }>("select user_id, workspace_id, views from public.visit order by user_id, workspace_id nulls first")).rows;
    expect(rows).toEqual([
      { user_id: USER_A, workspace_id: null, views: 2 },
      { user_id: USER_A, workspace_id: ws1, views: 2 },
      { user_id: USER_B, workspace_id: ws1, views: 1 },
    ]);
  });

  it("no user reads or writes the visits", async () => {
    await expect(as("authenticated", USER_A, () => db.query("select * from public.visit"))).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", USER_A, () => db.query("select public.record_visit($1, null)", [USER_A]))).rejects.toThrow(/permission denied/);
  });
});

describe("the GitHub App", () => {
  const row = "(1, 42, 'plancia-x', 'Plancia x', 'https://github.com/apps/plancia-x', 'acme', 'Iv1.x', 'cs', 'whs', '-----BEGIN RSA PRIVATE KEY-----')";
  it("only the server reads and writes its keys", async () => {
    await as("service_role", null, () => db.exec(`delete from public.github_app; insert into public.github_app (id, app_id, slug, name, html_url, owner, client_id, client_secret, webhook_secret, private_key) values ${row}`));
    expect((await as("service_role", null, () => db.query("select app_id from public.github_app"))).rows).toEqual([{ app_id: 42 }]);
    for (const [role, user] of [["authenticated", USER_A], ["anon", null]] as const) {
      await expect(as(role, user, () => db.query("select * from public.github_app"))).rejects.toThrow();
      await expect(as(role, user, () => db.query("delete from public.github_app"))).rejects.toThrow();
    }
  });

  it("is one per instance", async () => {
    await expect(
      as("service_role", null, () => db.exec(`insert into public.github_app (id, app_id, slug, name, html_url, owner, client_id, client_secret, webhook_secret, private_key) values ${row.replace("(1,", "(2,")}`)),
    ).rejects.toThrow();
  });
});

describe("the overview with a personal token", () => {
  const personal = (token?: string) =>
    answerOverview(new Request("http://localhost/api/overview", { headers: token ? { authorization: `Bearer ${token}` } : {} }), {
      overview: (hash) => as("service_role", null, async () => (await db.query<{ o: unknown }>("select public.personal_overview($1) as o", [hash])).rows[0]!.o as never),
    });

  beforeEach(async () => {
    await db.query("insert into public.personal_token (user_id, hash) values ($1, $2)", [USER_A, hashToken("plcu_a")]);
    await db.query("insert into public.personal_token (user_id, hash, revoked_at) values ($1, $2, now())", [USER_A, hashToken("plcu_old")]);
    await db.query("insert into public.personal_token (user_id, hash) values ($1, $2)", [USER_B, hashToken("plcu_b")]);
  });

  it("lists the workspaces of the token's user, each with its latest summary, and records the use", async () => {
    await db.query("insert into public.access (workspace_id, user_id) values ($1, $2)", [ws2, USER_A]);
    await pgliteStore.replaceIndex(ws1, { ...index, summary: { statuses: [], openDecisions: 7, blockers: [], deadlines: [] } }, "old", null);
    await pgliteStore.replaceIndex(ws1, index, "new", null);
    await db.query("update public.workspace set index_error = 'schema broken' where id = $1", [ws2]);

    const r = await personal("plcu_a");
    expect(r.status).toBe(200);
    const body = (await r.json()) as { format: number; projects: Record<string, unknown>[] };
    expect(body.format).toBe(1);
    expect(body.projects.map((p) => [p.name, p.repo, p.commit, p.indexError])).toEqual([
      ["One", "example/one", "new", null],
      ["Two", "example/two", null, "schema broken"],
    ]);
    expect(body.projects[0]!.summary).toEqual(index.summary);
    expect(body.projects[1]!.summary).toBeNull();
    const used = await db.query("select 1 from public.personal_token where used_at is not null");
    expect(used.rows).toHaveLength(1);

    const b = (await (await personal("plcu_b")).json()) as { projects: unknown[] };
    expect(b.projects).toEqual([]);
  });

  it("refuses missing, revoked and indexing tokens", async () => {
    expect((await personal()).status).toBe(401);
    expect((await personal("plcu_old")).status).toBe(401);
    expect((await personal("plcu_wrong")).status).toBe(401);
    expect((await personal("plc_good")).status).toBe(401);
  });

  it("no user reads the personal tokens or calls the function", async () => {
    await as("authenticated", USER_A, async () => {
      await expect(db.query("select 1 from public.personal_token")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.personal_overview('x')")).rejects.toThrow(/permission denied/);
    });
    await as("anon", null, async () => {
      await expect(db.query("select public.personal_overview('x')")).rejects.toThrow(/permission denied/);
    });
  });
});
