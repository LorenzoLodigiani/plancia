import Link from "next/link";
import { FileText, Layers, Quote } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Empty, Figure, PageHeader } from "@/components/plancia/page-shell";
import { TypeIcon } from "@/components/plancia/type-icon";
import { dataSource } from "@/lib/data";
import { compact, formatTokens } from "@/lib/documents";
import { hrefDocument } from "@/lib/paths";
import { countCitations } from "@/lib/view";
import { cn } from "@/lib/utils";

export const metadata = { title: "Documents · Plancia" };

const ORDERS = [
  { value: "path", label: "Path" },
  { value: "weight", label: "Weight" },
  { value: "citations", label: "Citations" },
] as const;
type Order = (typeof ORDERS)[number]["value"];

const OTHER = "Other";

export default async function Documents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ order?: string }> }) {
  const [{ id }, { order: o }] = await Promise.all([params, searchParams]);
  const order: Order = ORDERS.some((x) => x.value === o) ? (o as Order) : "path";
  const src = await dataSource();
  const [documents, items, relations] = await Promise.all([src.documents(id), src.items(id), src.relations(id)]);

  if (documents.length === 0) {
    return (
      <>
        <PageHeader title="Documents" />
        <Empty>No documents in the index. They appear after the first indexing run of the repo.</Empty>
      </>
    );
  }

  const citations = countCitations(relations);
  const itemsByFile = new Map<string, number>();
  for (const it of items) itemsByFile.set(it.path, (itemsByFile.get(it.path) ?? 0) + 1);
  const rows = documents.map((d) => ({ ...d, citedBy: citations.get(d.key) ?? 0, items: itemsByFile.get(d.path) ?? 0 }));

  const totalTokens = rows.reduce((s, d) => s + d.tokens, 0);
  const maxWeight = Math.max(...rows.map((d) => d.tokens));
  const mostCited = [...rows].sort((a, b) => b.citedBy - a.citedBy)[0]!;
  // "Central": among the heaviest (top quarter) and the most cited (top tenth). Few, so that it means something.
  const threshold = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * share)] ?? 0;
  const heavy = threshold(rows.map((d) => d.tokens), 0.75);
  const highlyCited = Math.max(5, threshold(rows.map((d) => d.citedBy), 0.9));

  const compare = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    order === "weight" ? b.tokens - a.tokens : order === "citations" ? b.citedBy - a.citedBy || b.tokens - a.tokens : a.path.localeCompare(b.path);
  const byArea = new Map<string, typeof rows>();
  for (const d of rows) byArea.set(d.area ?? OTHER, [...(byArea.get(d.area ?? OTHER) ?? []), d]);
  const areas = [...byArea].sort(([a], [b]) => (a === OTHER ? 1 : b === OTHER ? -1 : a.localeCompare(b)));

  return (
    <>
      <PageHeader
        title="Documents"
        description="The repo laid out, read-only. To change a document, ask the agent."
        actions={
          <nav className="inline-flex rounded-lg border bg-card p-0.5 text-sm" aria-label="Sort">
            {ORDERS.map((x) => (
              <Link
                key={x.value}
                href={x.value === "path" ? "?" : `?order=${x.value}`}
                aria-current={order === x.value ? "true" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-muted-foreground transition-colors hover:text-foreground",
                  order === x.value && "bg-accent font-medium text-accent-foreground",
                )}
              >
                {x.label}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label="Documents" value={rows.length.toLocaleString("en-US")} note={`in ${areas.length} ${areas.length === 1 ? "area" : "areas"}`} icon={FileText} tone="grey" />
        <Figure label="Total weight" value={compact(totalTokens)} note="tokens to read everything" icon={Layers} tone="grey" />
        <Figure
          label="Most cited"
          value={<span className="block truncate text-lg leading-8">{mostCited.title}</span>}
          note={`cited by ${mostCited.citedBy} sources`}
          icon={Quote}
          tone="amber"
        />
      </div>

      {areas.map(([area, list]) => (
        <section key={area} className="grid min-w-0 grid-cols-1 gap-2">
          <h2 className="flex items-baseline gap-2 px-1 text-sm font-medium">
            <span className="capitalize">{area}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{list.length}</span>
          </h2>
          <Card className="gap-0 py-1">
            <ul className="divide-y divide-border/70">
              {[...list].sort(compare).map((d) => {
                const central = d.tokens >= heavy && d.citedBy >= highlyCited;
                return (
                  <li key={d.key}>
                    <Link href={hrefDocument(id, d.path)} className="group flex items-center gap-3 px-4 py-3 hover:bg-accent/40">
                      <TypeIcon type={d.type ?? "document"} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium group-hover:text-accent-foreground">{d.title}</span>
                          {central && (
                            <span className="hidden shrink-0 rounded-sm px-1.5 py-px font-mono text-[0.65rem] tracking-wide text-amber-700 uppercase ring-1 ring-amber-300 ring-inset sm:inline" title="Heavy and much cited: worth keeping up to date">
                              central
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[0.7rem] text-muted-foreground">{d.path}</div>
                        <div className="mt-1 flex gap-3 text-xs text-muted-foreground sm:hidden">
                          <span>{formatTokens(d.tokens)}</span>
                          <span>cited by {d.citedBy}</span>
                          {d.items > 0 && <span>{d.items} items</span>}
                        </div>
                      </div>
                      <div className="hidden w-32 shrink-0 sm:block" title={formatTokens(d.tokens)}>
                        <div className="text-right text-xs text-muted-foreground tabular-nums">{formatTokens(d.tokens)}</div>
                        <div className="mt-1 h-1 bg-muted">
                          <div className="h-1 bg-primary/70" style={{ width: `${Math.max(3, (d.tokens / maxWeight) * 100)}%` }} />
                        </div>
                      </div>
                      <div className="hidden w-20 shrink-0 text-right sm:block">
                        <div className={cn("text-sm tabular-nums", d.citedBy >= highlyCited ? "font-semibold text-primary" : "text-muted-foreground")}>{d.citedBy}</div>
                        <div className="text-[0.7rem] text-muted-foreground">cited by</div>
                      </div>
                      <div className="hidden w-16 shrink-0 text-right md:block">
                        <div className="text-sm text-muted-foreground tabular-nums">{d.items || "—"}</div>
                        <div className="text-[0.7rem] text-muted-foreground">items</div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ))}
    </>
  );
}
