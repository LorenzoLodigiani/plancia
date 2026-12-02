import { answerOverview } from "../../../lib/personal";
import { personalStore, serviceClient } from "../../../lib/supabase-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The overview of a user's projects, for their agent: `plancia overview`, with a personal token. */
export function GET(request: Request) {
  return answerOverview(request, personalStore(serviceClient()));
}
