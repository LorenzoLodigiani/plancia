import { DEFAULT_LANG, isLang, LANGS, LOCALE, pickLang, type Lang } from "@plancia/core/messages";
import { en, type Dict } from "./en";
import { it } from "./it";

/**
 * The language of the screens (D22): the viewer's choice in a cookie, otherwise the browser's language,
 * otherwise English. Pure, so client components import it too; the server side is in `lib/lang.ts`.
 */
export { DEFAULT_LANG, isLang, LANGS, LOCALE, pickLang, type Lang, type Dict };

export const DICTS: Record<Lang, Dict> = { en, it };

export const dict = (lang: Lang = DEFAULT_LANG): Dict => DICTS[lang] ?? en;

/** The cookie that keeps the choice, for a year. */
export const LANG_COOKIE = "plancia-lang";
export const LANG_COOKIE_MAX_AGE = 365 * 86_400;

/** The language of a request: the cookie if it holds a known language, then `Accept-Language`. */
export const langOf = (cookie: string | null | undefined, acceptLanguage: string | null | undefined): Lang =>
  pickLang(isLang(cookie) ? cookie : null, acceptLanguage);
