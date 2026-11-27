import { NextResponse } from "next/server";
import { userClient } from "@/lib/supabase";

export async function POST(request: Request) {
  const db = await userClient();
  await db.auth.signOut();
  return NextResponse.redirect(new URL("/sign-in", request.url), { status: 303 });
}
