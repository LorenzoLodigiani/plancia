import { cookies, headers } from "next/headers";
import { cache } from "react";
import { dict, LANG_COOKIE, langOf, LOCALE, type Dict, type Lang } from "./i18n";

/** The language of this request, read once (server only). */
export const getLang = cache(async (): Promise<Lang> => {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return langOf(c.get(LANG_COOKIE)?.value, h.get("accept-language"));
});

/** What a server component needs to speak: the texts, the language and the locale for dates and numbers. */
export const getText = cache(async (): Promise<{ t: Dict; lang: Lang; locale: string }> => {
  const lang = await getLang();
  return { t: dict(lang), lang, locale: LOCALE[lang] };
});

/** `<title>`: "Today · Plancia". */
export async function titled(pick: (t: Dict) => string) {
  const { t } = await getText();
  return { title: `${pick(t)} · Plancia` };
}
