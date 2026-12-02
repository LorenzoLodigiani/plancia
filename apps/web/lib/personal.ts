import { OVERVIEW_FORMAT, type OverviewProject } from "@plancia/core";
import { hashToken } from "./receive";

/**
 * `GET /api/overview`: the overview of every project a user has access to, for their agent (`plancia overview`,
 * and `plancia today` once set up). The user is the one of the personal token in the Bearer header; the token
 * only reads. Kept apart from the route and the database so it can be tested without network.
 */

export interface PersonalStore {
  /** The overview of the token's user (token given as SHA-256 hash), or null if it does not exist or was revoked. */
  overview(hash: string): Promise<OverviewProject[] | null>;
}

/** Personal tokens start with this, so a token of the other kind is told apart before any lookup. */
export const PERSONAL_PREFIX = "plcu_";

export async function answerOverview(request: Request, store: PersonalStore): Promise<Response> {
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return fail(401, "missing token");
  if (!token.startsWith(PERSONAL_PREFIX)) return fail(401, "not a personal token: create one with the admin script's create-personal-token");
  const projects = await store.overview(hashToken(token));
  if (!projects) return fail(401, "invalid or revoked token");
  return Response.json({ format: OVERVIEW_FORMAT, projects }, { headers: { "cache-control": "no-store" } });
}

function fail(status: number, message: string): Response {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}
