import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Supabase client for Server Components and Server Actions, with the user's session in the cookies. RLS on. */
export async function userClient() {
  const jar = await cookies();
  return createServerClient(URL, KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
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
 * Local preview: pages read the index from a JSON file (PLANCIA_PREVIEW), without sign-in or network.
 * Never in production nor on Vercel.
 */
export function previewActive(): boolean {
  return Boolean(process.env.PLANCIA_PREVIEW) && process.env.NODE_ENV !== "production" && !process.env.VERCEL;
}

const PREVIEW_USER: Session = { id: "preview", email: "preview@example.com", name: "Preview", isAdmin: true };

/** The signed-in user, or a redirect to the sign-in page. */
export async function requireSession(): Promise<{ db: Awaited<ReturnType<typeof userClient>>; user: Session }> {
  const db = await userClient();
  if (previewActive()) return { db, user: PREVIEW_USER };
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
