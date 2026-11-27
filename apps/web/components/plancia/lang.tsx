"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { dict, LANG_COOKIE, LANG_COOKIE_MAX_AGE, LANGS, LOCALE, type Dict, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const Context = createContext<Lang>("en");

/** Gives client components the language the server chose for this request. */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <Context.Provider value={lang}>{children}</Context.Provider>;
}

/** The texts in client components: `const { t } = useText()`. */
export function useText(): { t: Dict; lang: Lang; locale: string } {
  const lang = useContext(Context);
  return { t: dict(lang), lang, locale: LOCALE[lang] };
}

/** EN | IT: the choice is kept in a cookie of this browser, and the page is rendered again. */
export function LangSwitch({ className }: { className?: string }) {
  const { t, lang } = useText();
  const router = useRouter();
  const choose = (l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=${LANG_COOKIE_MAX_AGE}; samesite=lax`;
    router.refresh();
  };
  return (
    <div role="group" aria-label={t.app.language} className={cn("inline-flex rounded-sm border bg-background p-0.5", className)}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={l === lang}
          onClick={() => l !== lang && choose(l)}
          className={cn(
            "h-5 rounded-[2px] px-1.5 font-mono text-[0.65rem] tracking-wider uppercase",
            l === lang ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
