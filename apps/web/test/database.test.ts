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
// Come i progetti Supabase nuovi: l'uso dello schema sì, nessun privilegio sulle tabelle.
// I grant devono venire dalle migrazioni.
const PRIVILEGI = `grant usage on schema public to anon, authenticated, service_role;`;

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
  await db.exec(PRIVILEGI);
  for (const f of (await readdir(MIGRAZIONI)).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile(path.join(MIGRAZIONI, f), "utf8"));
  }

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

describe("commit e viste", () => {
  const recente = new Date(Date.now() - 3_600_000).toISOString();
  const vecchio = new Date(Date.now() - 120 * 86_400_000).toISOString();
  // Una funzione: l'indice si carica in beforeAll, dopo che il describe è stato letto.
  const conCommit = (): Indice => ({
    ...indice,
    commit: [
      { sha: "a".repeat(40), autore: "Marta Rossi", data: recente, messaggio: "Furgone: preventivi", file: ["lavoro/todo.md"] },
      { sha: "b".repeat(40), autore: "Luca", data: vecchio, messaggio: "Vecchio", file: [] },
    ],
  });

  it("tiene i commit degli ultimi 90 giorni, senza doppioni, e salva viste, etichette e sezioni", async () => {
    await invia({ indice: conCommit() }, "plc_buono");
    await invia({ indice: conCommit() }, "plc_buono");
    const c = await db.query<{ messaggio: string; file: string[] }>("select messaggio, file from public.commit where workspace_id = $1", [ws1]);
    expect(c.rows).toEqual([{ messaggio: "Furgone: preventivi", file: ["lavoro/todo.md"] }]);
    const v = await db.query<{ viste: unknown[] }>("select viste from public.indicizzazione where workspace_id = $1 order by id desc limit 1", [ws1]);
    expect(v.rows[0]!.viste).toEqual(indice.viste);
    expect(indice.viste.map((x) => x.nome)).toEqual(["Fornitori", "Lavoro", "Roadmap prodotto", "Contatti", "Clienti"]);
    const e = await db.query<{ etichette: unknown }>("select etichette from public.indicizzazione where workspace_id = $1 order by id desc limit 1", [ws1]);
    expect(e.rows[0]!.etichette).toEqual(indice.etichette);
    const s = await db.query<{ sezione: string | null }>("select sezione from public.oggetto where workspace_id = $1 and chiave = 'fase-prodotto:2.1'", [ws1]);
    expect(s.rows[0]!.sezione).toBe("Furgone");
    const a = await db.query<{ altrove: { percorso: string }[] }>("select altrove from public.oggetto where workspace_id = $1 and chiave = 'contatto:giulia-bianchi-pedali-veloci'", [ws1]);
    expect(a.rows[0]!.altrove.map((x) => x.percorso)).toEqual(["contatti/sponsor.md"]);
  });

  it("salva categoria, ruoli e sintesi per la panoramica", async () => {
    await invia({ indice }, "plc_buono");
    const r = await db.query<{ categoria: string | null; ruoli: unknown; sintesi: { blocchi: unknown[] } | null }>(
      "select categoria, ruoli, sintesi from public.indicizzazione where workspace_id = $1 order by id desc limit 1",
      [ws1],
    );
    expect(r.rows[0]).toEqual({ categoria: "business", ruoli: indice.ruoli, sintesi: indice.sintesi });
  });

  it("un indice senza sintesi (Action vecchia) si salva lo stesso", async () => {
    const { sintesi: _s, categoria: _c, ruoli: _r, ...vecchio } = indice;
    await invia({ indice: vecchio }, "plc_buono");
    const r = await db.query<{ categoria: string | null; ruoli: unknown; sintesi: unknown }>(
      "select categoria, ruoli, sintesi from public.indicizzazione where workspace_id = $1 order by id desc limit 1",
      [ws1],
    );
    expect(r.rows[0]).toEqual({ categoria: null, ruoli: {}, sintesi: null });
  });

  it("i commit si leggono solo con l'accesso al workspace", async () => {
    await invia({ indice: conCommit() }, "plc_buono");
    const a = await come("authenticated", UTENTE_A, async () => (await db.query("select 1 from public.commit")).rows.length);
    const b = await come("authenticated", UTENTE_B, async () => (await db.query("select 1 from public.commit")).rows.length);
    expect([a, b]).toEqual([1, 0]);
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
    expect(b).toBe(0);
    await come("anon", null, async () => {
      await expect(db.query("select 1 from public.documento")).rejects.toThrow(/permission denied/);
    });
  });

  it("nessun utente legge i token né scrive nell'indice", async () => {
    await come("authenticated", UTENTE_A, async () => {
      await expect(db.query("select 1 from public.token_indicizzazione")).rejects.toThrow(/permission denied/);
      await expect(db.query("delete from public.documento")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.sostituisci_indice($1, '{}'::jsonb)", [ws1])).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.verifica_token('x')")).rejects.toThrow(/permission denied/);
    });
    expect(await conta("documento", ws1)).toBe(indice.documenti.length);
  });
});
