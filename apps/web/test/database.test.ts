import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { PGlite } from "@electric-sql/pglite";
import { costruisciIndice, leggiSchema, potatura, type Indice } from "@plancia/core";
import { sorgenteLocale } from "@plancia/core/locale";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashToken, riceviIndice, type Archivio } from "../lib/ricezione";

/**
 * La migrazione vera, su Postgres in WebAssembly. Di Supabase si simula solo il minimo:
 * i ruoli anon/authenticated/service_role, auth.users e auth.uid().
 */

const QUI = path.dirname(fileURLToPath(import.meta.url));
const MIGRAZIONI = path.resolve(QUI, "../../../supabase/migrations");
const DEMO = path.resolve(QUI, "../../../examples/demo");

const FINTO_SUPABASE = `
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
// I privilegi che Supabase dà di default sulle tabelle di public: a fermare gli utenti è la RLS.
const PRIVILEGI = `
  grant usage on schema public to anon, authenticated, service_role;
  grant all on all tables in schema public to anon, authenticated, service_role;
  grant all on all sequences in schema public to anon, authenticated, service_role;
`;

const UTENTE_A = "00000000-0000-0000-0000-00000000000a";
const UTENTE_B = "00000000-0000-0000-0000-00000000000b";

let db: PGlite;
let indice: Indice;
let ws1: string;
let ws2: string;

/** Esegue come un ruolo (e un utente), poi torna superutente. */
async function come<T>(ruolo: string, utente: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [utente ?? ""]);
  await db.exec(`set role ${ruolo}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

const archivioPglite: Archivio = {
  verificaToken: (hash) =>
    come("service_role", null, async () => (await db.query<{ ws: string | null }>("select public.verifica_token($1) as ws", [hash])).rows[0]!.ws),
  sostituisciIndice: (workspace, ix, commit, durata) =>
    come("service_role", null, async () => {
      const r = await db.query<{ id: number }>("select public.sostituisci_indice($1, $2, $3, $4) as id", [workspace, JSON.stringify(ix), commit, durata]);
      return Number(r.rows[0]!.id);
    }),
};

const conta = async (tabella: string, ws: string) =>
  Number((await db.query<{ n: number }>(`select count(*)::int as n from public.${tabella} where workspace_id = $1`, [ws])).rows[0]!.n);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(FINTO_SUPABASE);
  for (const f of (await readdir(MIGRAZIONI)).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile(path.join(MIGRAZIONI, f), "utf8"));
  }
  await db.exec(PRIVILEGI);

  const schema = leggiSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  indice = await costruisciIndice(sorgenteLocale(DEMO, potatura(schema)), schema);
}, 30_000);

beforeEach(async () => {
  await db.exec("truncate public.workspace, auth.users cascade");
  await db.query("insert into auth.users (id, email) values ($1, 'a@esempio.it'), ($2, 'b@esempio.it')", [UTENTE_A, UTENTE_B]);
  const r = await db.query<{ id: string }>(
    "insert into public.workspace (nome, repo) values ('Uno', 'esempio/uno'), ('Due', 'esempio/due') returning id",
  );
  [ws1, ws2] = r.rows.map((x) => x.id) as [string, string];
  await db.query("insert into public.accesso (workspace_id, utente_id) values ($1, $2)", [ws1, UTENTE_A]);
  await db.query("insert into public.token_indicizzazione (workspace_id, hash) values ($1, $2)", [ws1, hashToken("plc_buono")]);
  await db.query("insert into public.token_indicizzazione (workspace_id, hash, revocato_il) values ($1, $2, now())", [ws1, hashToken("plc_revocato")]);
});

const invia = (corpo: unknown, token?: string, gzip = true) =>
  riceviIndice(
    new Request("http://localhost/api/indice", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: gzip ? gzipSync(JSON.stringify(corpo)) : JSON.stringify(corpo),
    }),
    archivioPglite,
  );

describe("ricezione dell'indice", () => {
  it("salva l'indice compresso del workspace del token", async () => {
    const r = await invia({ indice, commit: "abc123", durataMs: 42 }, "plc_buono");
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ documenti: indice.documenti.length, oggetti: indice.oggetti.length, legami: indice.legami.length });
    expect(await conta("documento", ws1)).toBe(indice.documenti.length);
    expect(await conta("oggetto", ws1)).toBe(indice.oggetti.length);
    expect(await conta("legame", ws1)).toBe(indice.legami.length);
    expect(await conta("documento", ws2)).toBe(0);

    const ix = await db.query<{ commit_sha: string; durata_ms: number }>("select commit_sha, durata_ms from public.indicizzazione");
    expect(ix.rows).toEqual([{ commit_sha: "abc123", durata_ms: 42 }]);
    const t = await db.query("select 1 from public.token_indicizzazione where usato_il is not null");
    expect(t.rows).toHaveLength(1);
  });

  it("sostituisce l'indice invece di aggiungerlo", async () => {
    await invia({ indice }, "plc_buono");
    const ridotto: Indice = { ...indice, documenti: indice.documenti.slice(0, 2), oggetti: [], legami: [] };
    expect((await invia({ indice: ridotto }, "plc_buono", false)).status).toBe(200);
    expect(await conta("documento", ws1)).toBe(2);
    expect(await conta("oggetto", ws1)).toBe(0);
    expect(await conta("indicizzazione", ws1)).toBe(2);
  });

  it("conserva i campi degli oggetti", async () => {
    await invia({ indice }, "plc_buono");
    const r = await db.query<{ stato: string; campi: Record<string, string>; riga_fine: number }>(
      "select stato, campi, riga_fine from public.oggetto where workspace_id = $1 and chiave = 'task:T1'",
      [ws1],
    );
    expect(r.rows[0]).toMatchObject({ stato: "in corso", campi: { owner: "Marta" }, riga_fine: 9 });
  });

  it("rifiuta token mancanti, sbagliati o revocati, e corpi non validi", async () => {
    expect((await invia({ indice })).status).toBe(401);
    expect((await invia({ indice }, "plc_sbagliato")).status).toBe(401);
    expect((await invia({ indice }, "plc_revocato")).status).toBe(401);
    expect((await invia({ indice: { documenti: [] } }, "plc_buono")).status).toBe(400);
    expect(await conta("indicizzazione", ws1)).toBe(0);
  });
});

describe("accesso per workspace (RLS)", () => {
  beforeEach(async () => {
    await invia({ indice }, "plc_buono");
    await archivioPglite.sostituisciIndice(ws2, indice, null, null);
  });

  it("un utente legge solo i workspace a cui ha accesso", async () => {
    const visti = await come("authenticated", UTENTE_A, async () => ({
      workspace: (await db.query<{ nome: string }>("select nome from public.workspace")).rows.map((r) => r.nome),
      documenti: new Set((await db.query<{ workspace_id: string }>("select workspace_id from public.documento")).rows.map((r) => r.workspace_id)),
    }));
    expect(visti.workspace).toEqual(["Uno"]);
    expect([...visti.documenti]).toEqual([ws1]);
  });

  it("chi non ha accessi non vede niente, nemmeno da anonimo", async () => {
    const b = await come("authenticated", UTENTE_B, async () => (await db.query("select 1 from public.oggetto")).rows.length);
    const anon = await come("anon", null, async () => (await db.query("select 1 from public.documento")).rows.length);
    expect([b, anon]).toEqual([0, 0]);
  });

  it("nessun utente legge i token né scrive nell'indice", async () => {
    await come("authenticated", UTENTE_A, async () => {
      expect((await db.query("select 1 from public.token_indicizzazione")).rows).toHaveLength(0);
      await expect(db.query("delete from public.documento")).resolves.toMatchObject({ affectedRows: 0 });
      await expect(db.query("select public.sostituisci_indice($1, '{}'::jsonb)", [ws1])).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.verifica_token('x')")).rejects.toThrow(/permission denied/);
    });
    expect(await conta("documento", ws1)).toBe(indice.documenti.length);
  });
});
