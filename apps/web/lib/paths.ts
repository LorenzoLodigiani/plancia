/** The addresses of a workspace's pages. Keys contain `/`, `#`, `@`: they are passed encoded. */

export const hrefWorkspace = (ws: string, sub = "") => `/w/${ws}${sub ? `/${sub}` : ""}`;

export const hrefItem = (ws: string, key: string) => `/w/${ws}/item?k=${encodeURIComponent(key)}`;

export const hrefDocument = (ws: string, path: string) => `/w/${ws}/documents/${path.split("/").map(encodeURIComponent).join("/")}`;

/** Where any key of the index leads: a document, an item, or the search for an unresolved ID. */
export function hrefKey(ws: string, key: string): string {
  if (key.startsWith("doc:")) return hrefDocument(ws, key.slice(4));
  if (key.startsWith("id:")) return `/w/${ws}/search?q=${encodeURIComponent(key.slice(3))}`;
  return hrefItem(ws, key);
}

/**
 * Where to go after signing in: a path of this site, never another one. `/\evil.example` and `//evil.example`
 * look like paths but browsers read them as other hosts, so the address is resolved and must stay here.
 */
export function returnPath(from: string): string {
  if (!from.startsWith("/") || /[\\\u0000-\u001f]/.test(from)) return "/";
  try {
    const base = "https://plancia.invalid";
    const url = new URL(from, base);
    if (url.origin !== base) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
