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
