import { NextResponse } from "next/server";
import { previewActive, userClient } from "@/lib/supabase";

export async function POST(request: Request) {
  if (previewActive()) return NextResponse.redirect(new URL("/", request.url), { status: 303 });
  const db = await userClient();
  await db.auth.signOut();
  return NextResponse.redirect(new URL("/sign-in", request.url), { status: 303 });
}
