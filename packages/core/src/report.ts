import type { Index } from "./model.ts";

/** A compact report of the index: printed by `inspect` and by the Action. */
export function report(ix: Index, ms: number): string {
  const out: string[] = [];
  const tokens = ix.documents.reduce((s, d) => s + d.tokens, 0);
  out.push(`${ix.project}${ix.category ? ` [${ix.category}]` : ""}: ${ix.documents.length} documents (~${tokens.toLocaleString("en-US")} tokens), ${ix.items.length} items, ${ix.relations.length} relations, in ${ms} ms`);

  out.push("", "Items by type");
  for (const type of [...new Set(ix.items.map((o) => o.type))]) {
    const list = ix.items.filter((o) => o.type === type);
    const withId = list.filter((o) => o.id).length;
    const statuses = tally(list.map((o) => o.status ?? "—"));
    out.push(`  ${type.padEnd(16)} ${String(list.length).padStart(4)}  with ID ${withId}  · ${statuses}`);
  }

  const roles = Object.entries(ix.roles ?? {});
  if (roles.length) out.push("", "Roles", `  ${roles.map(([t, r]) => (t === r ? t : `${t} → ${r}`)).join(" · ")}`);

  out.push("", "Relations by kind");
  out.push(`  ${tally(ix.relations.map((l) => l.kind))}`);
  const cites = ix.relations.filter((l) => l.kind === "cites");
  out.push(`  citations resolved ${cites.filter((l) => l.resolved).length} of ${cites.length}`);

  const byTarget = new Map<string, Set<string>>();
  for (const l of cites) byTarget.set(l.to, (byTarget.get(l.to) ?? new Set()).add(l.path));
  const top = [...byTarget].sort((a, b) => b[1].size - a[1].size).slice(0, 10);
  out.push("", "Most cited IDs (distinct documents)");
  out.push("  " + top.map(([k, s]) => `${k} ${s.size}`).join(" · "));

  const heavy = [...ix.documents].sort((a, b) => b.tokens - a.tokens).slice(0, 5);
  out.push("", "Heaviest documents");
  for (const d of heavy) out.push(`  ${String(d.tokens).padStart(7)}  ${d.path}`);

  out.push("", "Diagnostics");
  const byCode = new Map<string, typeof ix.diagnostics>();
  for (const d of ix.diagnostics) byCode.set(d.code, [...(byCode.get(d.code) ?? []), d]);
  if (byCode.size === 0) out.push("  no problems");
  for (const [code, list] of byCode) {
    out.push(`  ${code} (${list.length})`);
    for (const d of list.slice(0, 5)) out.push(`    ${d.path ? `${d.path}:${d.line ?? ""}  ` : ""}${d.message}`);
    if (list.length > 5) out.push(`    … and ${list.length - 5} more`);
  }
  return out.join("\n");
}

function tally(values: string[]): string {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ");
}
