import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { previewActive } from "./lib/preview";

/**
 * Refreshes the session on every request and sends whoever is not signed in to the sign-in page.
 * The index API, the overview API and the GitHub webhook stay out: they authenticate with the workspace
 * token, the personal token and the App's signature, not with the session.
 */
export async function proxy(request: NextRequest) {
  // Local preview (PLANCIA_PREVIEW, development only): no sign-in.
  if (previewActive()) return NextResponse.next();
  let response = NextResponse.next({ request });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        // Only the server reads the session (there is no Supabase client in the browser): HttpOnly, and Secure on https.
        const secure = request.nextUrl.protocol === "https:";
        for (const { name, value, options } of list) response.cookies.set(name, value, { ...options, httpOnly: true, secure });
      },
    },
  });

  const { data } = await db.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;

  if (!signedIn && path !== "/sign-in") {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    // The whole address, query included: `/w/<id>/item?k=…` without its `k` is a 404.
    const back = path + request.nextUrl.search;
    url.search = back === "/" ? "" : `?from=${encodeURIComponent(back)}`;
    return NextResponse.redirect(url);
  }
  if (signedIn && path === "/sign-in") return NextResponse.redirect(new URL("/", request.url));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|api/index$|api/overview$|api/github$).*)"],
};
