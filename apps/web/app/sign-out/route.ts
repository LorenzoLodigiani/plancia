import { NextResponse } from "next/server";
import { previewActive, userClient } from "@/lib/supabase";

/**
 * The redirects are relative: behind a proxy or in a container `request.url` is the server's own address
 * (`0.0.0.0:3000`), not the one the browser used.
 */
const to = (location: string) => new NextResponse(null, { status: 303, headers: { Location: location } });

export async function POST() {
  if (previewActive()) return to("/");
  const db = await userClient();
  await db.auth.signOut();
  return to("/sign-in");
}
