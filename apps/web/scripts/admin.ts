/**
 * Amministrazione da backend: la registrazione è disattivata, utenti e accessi si creano da qui.
 *
 *   npm run admin -w @plancia/web -- crea-workspace <nome> <owner/repo> [branch]
 *   npm run admin -w @plancia/web -- crea-utente <email> <nome> [--admin]
 *   npm run admin -w @plancia/web -- dai-accesso <email> <owner/repo>
 *   npm run admin -w @plancia/web -- crea-token <owner/repo> [nome]
 *   npm run admin -w @plancia/web -- revoca-token <owner/repo>
 *   npm run admin -w @plancia/web -- elenco
 *
 * Legge NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY da apps/web/.env.local.
 */
import { randomBytes } from "node:crypto";
import { hashToken } from "../lib/ricezione";
import { clientServizio } from "../lib/supabase-servizio";

const db = clientServizio();
const [comando, ...args] = process.argv.slice(2);

function fallisci(msg: string): never {
  console.error(msg);
  process.exit(1);
}
const ok = <T>(r: { data: T; error: { message: string } | null }): T => (r.error ? fallisci(r.error.message) : r.data);

async function workspace(repo: string): Promise<{ id: string; nome: string }> {
  const ws = ok(await db.from("workspace").select("id, nome").eq("repo", repo).maybeSingle());
  return ws ?? fallisci(`nessun workspace per ${repo}`);
}

async function utente(email: string): Promise<string> {
  // Pochi utenti per istanza: una pagina basta.
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) fallisci(error.message);
  const trovato = data.users.find((u) => u.email?.toLowerCase() === email.trim().toLowerCase());
  return trovato?.id ?? fallisci(`nessun utente con email ${email}. Utenti: ${data.users.map((u) => u.email).join(", ")}`);
}

switch (comando) {
  case "crea-workspace": {
    const [nome, repo, branch = "main"] = args;
    if (!nome || !repo) fallisci("uso: crea-workspace <nome> <owner/repo> [branch]");
    const ws = ok(await db.from("workspace").insert({ nome, repo, branch }).select("id").single());
    console.log(`workspace ${nome} creato (${ws?.id})`);
    break;
  }
  case "crea-utente": {
    const [email, nome] = args;
    if (!email || !nome) fallisci("uso: crea-utente <email> <nome> [--admin]");
    const password = randomBytes(15).toString("base64url");
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) fallisci(error.message);
    ok(await db.from("profilo").insert({ utente_id: data.user!.id, nome, email_git: email, amministratore: args.includes("--admin") }));
    console.log(`utente ${email} creato. Password iniziale (mostrata solo ora): ${password}`);
    break;
  }
  case "dai-accesso": {
    const [email, repo] = args;
    if (!email || !repo) fallisci("uso: dai-accesso <email> <owner/repo>");
    const ws = await workspace(repo);
    const id = await utente(email);
    ok(await db.from("accesso").upsert({ workspace_id: ws.id, utente_id: id }));
    // Si rilegge la riga: il messaggio di successo deve dire il vero.
    const riga = ok(await db.from("accesso").select("utente_id").eq("workspace_id", ws.id).eq("utente_id", id).maybeSingle());
    if (!riga) fallisci(`accesso non registrato per ${email} su ${ws.nome}`);
    console.log(`${email} ha accesso a ${ws.nome}`);
    break;
  }
  case "crea-token": {
    const [repo, nome = null] = args;
    if (!repo) fallisci("uso: crea-token <owner/repo> [nome]");
    const ws = await workspace(repo);
    const token = `plc_${randomBytes(32).toString("base64url")}`;
    ok(await db.from("token_indicizzazione").insert({ workspace_id: ws.id, hash: hashToken(token), nome }));
    console.log(`Token per ${ws.nome} (mostrato solo ora, mettilo nei segreti del repo come PLANCIA_TOKEN):\n${token}`);
    break;
  }
  case "revoca-token": {
    const [repo] = args;
    if (!repo) fallisci("uso: revoca-token <owner/repo>");
    const ws = await workspace(repo);
    ok(await db.from("token_indicizzazione").update({ revocato_il: new Date().toISOString() }).eq("workspace_id", ws.id).is("revocato_il", null));
    console.log(`token di ${ws.nome} revocati`);
    break;
  }
  case "elenco": {
    const ws = ok(await db.from("workspace").select("nome, repo, branch, indicizzazione(ricevuta_il, documenti, oggetti, legami)").order("nome"));
    for (const w of ws ?? []) {
      const ultima = [...(w.indicizzazione ?? [])].sort((a, b) => b.ricevuta_il.localeCompare(a.ricevuta_il))[0];
      console.log(`${w.nome}  ${w.repo}@${w.branch}  ${ultima ? `ultima indicizzazione ${ultima.ricevuta_il}: ${ultima.documenti} documenti, ${ultima.oggetti} oggetti` : "mai indicizzato"}`);
    }
    break;
  }
  default:
    fallisci("comandi: crea-workspace, crea-utente, dai-accesso, crea-token, revoca-token, elenco");
}
