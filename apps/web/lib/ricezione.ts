import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import type { Indice } from "@plancia/core";

/**
 * Riceve l'indice dall'Action di un repo collegato e lo sostituisce a quello del workspace.
 * Separato dalla route e dal database perché si possa provare senza rete.
 */

export interface Archivio {
  /** Il workspace del token (dato come hash SHA-256), oppure null se non esiste o è revocato. */
  verificaToken(hash: string): Promise<string | null>;
  sostituisciIndice(workspace: string, indice: Indice, commit: string | null, durataMs: number | null): Promise<number>;
}

/** Il corpo che manda l'Action, in JSON, di solito compresso con gzip. */
export interface Invio {
  indice: Indice;
  commit?: string | null;
  durataMs?: number | null;
}

/** Oltre questo, decompresso, il corpo si rifiuta. */
export const LIMITE_BYTE = 64 * 1024 * 1024;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function riceviIndice(richiesta: Request, archivio: Archivio): Promise<Response> {
  const token = /^Bearer\s+(\S+)$/i.exec(richiesta.headers.get("authorization") ?? "")?.[1];
  if (!token) return errore(401, "token mancante");
  const workspace = await archivio.verificaToken(hashToken(token));
  if (!workspace) return errore(401, "token non valido o revocato");

  let invio: Invio;
  try {
    const grezzo = Buffer.from(await richiesta.arrayBuffer());
    const gzip = grezzo[0] === 0x1f && grezzo[1] === 0x8b;
    const testo = (gzip ? gunzipSync(grezzo, { maxOutputLength: LIMITE_BYTE }) : grezzo).toString("utf8");
    invio = JSON.parse(testo) as Invio;
  } catch (e) {
    return errore(400, `corpo non leggibile: ${(e as Error).message}`);
  }

  const problema = controllaIndice(invio?.indice);
  if (problema) return errore(400, problema);

  try {
    const id = await archivio.sostituisciIndice(workspace, invio.indice, invio.commit ?? null, invio.durataMs ?? null);
    const { documenti, oggetti, legami } = invio.indice;
    return Response.json({ indicizzazione: id, documenti: documenti.length, oggetti: oggetti.length, legami: legami.length });
  } catch (e) {
    return errore(500, `indice non salvato: ${(e as Error).message}`);
  }
}

function controllaIndice(ix: unknown): string | null {
  if (!ix || typeof ix !== "object") return "manca l'indice";
  const i = ix as Record<string, unknown>;
  for (const k of ["documenti", "oggetti", "legami"]) if (!Array.isArray(i[k])) return `indice senza ${k}`;
  return null;
}

function errore(stato: number, messaggio: string): Response {
  return Response.json({ errore: messaggio }, { status: stato });
}
