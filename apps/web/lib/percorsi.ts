/** Gli indirizzi delle pagine di un workspace. Le chiavi contengono `/`, `#`, `@`: si passano codificate. */

export const hrefWorkspace = (ws: string, sotto = "") => `/w/${ws}${sotto ? `/${sotto}` : ""}`;

export const hrefOggetto = (ws: string, chiave: string) => `/w/${ws}/oggetto?k=${encodeURIComponent(chiave)}`;

export const hrefDocumento = (ws: string, percorso: string) =>
  `/w/${ws}/documenti/${percorso.split("/").map(encodeURIComponent).join("/")}`;

/** Dove porta una chiave qualsiasi dell'indice: documento, oggetto, oppure la ricerca per un ID non risolto. */
export function hrefChiave(ws: string, chiave: string): string {
  if (chiave.startsWith("doc:")) return hrefDocumento(ws, chiave.slice(4));
  if (chiave.startsWith("id:")) return `/w/${ws}/cerca?q=${encodeURIComponent(chiave.slice(3))}`;
  return hrefOggetto(ws, chiave);
}
