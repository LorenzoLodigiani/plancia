import { after } from "next/server";
import { githubClient, validSignature } from "../../../lib/github";
import { indexPush, type PushEvent } from "../../../lib/github-index";
import { readLimited } from "../../../lib/receive";
import { githubStore, serviceClient } from "../../../lib/supabase-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GitHub caps a webhook payload at 25 MB: nothing larger is GitHub's. */
const MAX_WEBHOOK = 25 * 1024 * 1024;

/**
 * The webhook of the GitHub App (D24). GitHub waits ten seconds at most: the answer goes back at once,
 * and the push is indexed after it. Only what is signed with the App's secret is read.
 */

export async function POST(request: Request) {
  const raw = await readLimited(request, MAX_WEBHOOK);
  if (!raw) return Response.json({ error: "payload too large" }, { status: 413 });
  const body = raw.toString("utf8");
  const store = githubStore(serviceClient());
  const app = await store.app();
  if (!app) return Response.json({ error: "no GitHub App on this Plancia" }, { status: 404 });
  if (!validSignature(app.webhookSecret, body, request.headers.get("x-hub-signature-256"))) return Response.json({ error: "invalid signature" }, { status: 401 });

  const kind = request.headers.get("x-github-event");
  if (kind === "ping") return Response.json({ ok: true });
  if (kind !== "push") return new Response(null, { status: 204 });

  let event: PushEvent;
  try {
    event = JSON.parse(body) as PushEvent;
  } catch {
    return Response.json({ error: "unreadable body" }, { status: 400 });
  }
  after(async () => {
    try {
      const outcome = await indexPush({ store, github: githubClient(app) }, event);
      console.log("github push", event.repository?.full_name, event.ref, JSON.stringify(outcome));
    } catch (e) {
      // The details go to the server log; GitHub already has its answer.
      console.error("github push not indexed", event.repository?.full_name, e);
    }
  });
  return Response.json({ accepted: true }, { status: 202 });
}
