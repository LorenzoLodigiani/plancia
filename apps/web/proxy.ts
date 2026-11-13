import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Rinnova la sessione a ogni richiesta e manda alla pagina di accesso chi non è collegato.
 * L'API dell'indice resta fuori: si autentica con il token del workspace, non con la sessione.
 */
export async function proxy(richiesta: NextRequest) {
  // Anteprima locale (PLANCIA_ANTEPRIMA, solo in sviluppo): niente login.
  if (process.env.PLANCIA_ANTEPRIMA && process.env.NODE_ENV !== "production" && !process.env.VERCEL) return NextResponse.next();
  let risposta = NextResponse.next({ request: richiesta });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => richiesta.cookies.getAll(),
      setAll: (lista) => {
        for (const { name, value } of lista) richiesta.cookies.set(name, value);
        risposta = NextResponse.next({ request: richiesta });
        for (const { name, value, options } of lista) risposta.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await db.auth.getClaims();
  const collegato = Boolean(data?.claims?.sub);
  const percorso = richiesta.nextUrl.pathname;

  if (!collegato && percorso !== "/accedi") {
    const url = richiesta.nextUrl.clone();
    url.pathname = "/accedi";
    url.search = percorso === "/" ? "" : `?da=${encodeURIComponent(percorso)}`;
    return NextResponse.redirect(url);
  }
  if (collegato && percorso === "/accedi") return NextResponse.redirect(new URL("/", richiesta.url));
  return risposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|api/indice).*)"],
};
