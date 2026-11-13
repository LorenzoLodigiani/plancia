import { NextResponse } from "next/server";
import { clientUtente } from "../../lib/supabase";

export async function POST(richiesta: Request) {
  const db = await clientUtente();
  await db.auth.signOut();
  return NextResponse.redirect(new URL("/accedi", richiesta.url), { status: 303 });
}
