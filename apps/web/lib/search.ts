/**
 * The PostgREST `or` filter that finds `text` inside any of `columns`, case-insensitive. The value goes in
 * double quotes, so a comma, a dot, a colon or a parenthesis in the search ("Rossi, Mario", "f(x)") is text,
 * not syntax. `%` and `_` are escaped for LIKE; `*`, which PostgREST reads as `%`, becomes `_` (any one
 * character), so "a*b" finds "a*b" and does not match every document.
 */
export function ilikeAny(columns: string[], text: string): string {
  const like = text.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, "_");
  const quoted = `"%${like.replace(/[\\"]/g, (c) => `\\${c}`)}%"`;
  return columns.map((c) => `${c}.ilike.${quoted}`).join(",");
}
