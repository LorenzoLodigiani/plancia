import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { previewActive } from "./preview";

export { previewActive };

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Supabase client for Server Components and Server Actions, with the user's session in the cookies. RLS on. */
export async function userClient() {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  // Only the server reads the session: HttpOnly always, Secure when the request came over https.
  const secure = (h.get("x-forwarded-proto") ?? "").split(",")[0]?.trim() === "https";
  return createServerClient(URL, KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, { ...options, httpOnly: true, secure });
        } catch {
          // From a Server Component cookies cannot be written: the proxy refreshes them.
        }
      },
    },
  });
}

export interface Session {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
}

/**
 * The user of the local preview. Not an administrator: `next dev` answers the whole local network, and the
 * screens of an administrator would reach the real database with the secret key when `.env.local` has one.
 */
const PREVIEW_USER: Session = { id: "preview", email: "preview@example.com", name: "Preview", isAdmin: false };

/**
 * The signed-in user, or a redirect to the sign-in page. In the local preview there is no database client
 * (`db` is null): a fresh clone has no keys, and the preview reads only its JSON file.
 */
export async function requireSession(): Promise<{ db: Awaited<ReturnType<typeof userClient>> | null; user: Session }> {
  if (previewActive()) return { db: null, user: PREVIEW_USER };
  const db = await userClient();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/sign-in");
  const { data: profile } = await db.from("profile").select("name, is_admin").eq("user_id", claims.sub).maybeSingle();
  return {
    db,
    user: {
      id: claims.sub,
      email: String(claims.email ?? ""),
      name: profile?.name ?? String(claims.email ?? ""),
      isAdmin: profile?.is_admin ?? false,
    },
  };
}
