import { receiveIndex } from "../../../lib/receive";
import { serviceClient, supabaseStore } from "../../../lib/supabase-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Receives the index from the `index` Action of a linked repo. */
export function POST(request: Request) {
  return receiveIndex(request, supabaseStore(serviceClient()));
}
