import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { convertManifest } from "@/lib/github";
import { requireSession } from "@/lib/supabase";
import { githubStore, serviceClient } from "@/lib/supabase-service";

/**
 * Where GitHub sends the administrator back after creating the App from the manifest: the code becomes the
 * App's keys, kept in the database. Only an administrator, and only a request that started from our page.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  // Relative: behind a proxy or in a container `request.url` is the server's own address, not the browser's.
  const back = (q = "") => new NextResponse(null, { status: 307, headers: { Location: `/setup/github${q}` } });
  const { user } = await requireSession();
  if (!user.isAdmin) return back();
  const jar = await cookies();
  const state = jar.get("plancia-gh-state")?.value;
  jar.delete({ name: "plancia-gh-state", path: "/setup/github" });
  const code = url.searchParams.get("code");
  if (!code || !state || url.searchParams.get("state") !== state) return back("?error=state");
  try {
    await githubStore(serviceClient()).saveApp(await convertManifest(code));
  } catch (e) {
    console.error("GitHub App not created", e);
    return back("?error=create");
  }
  return back();
}
