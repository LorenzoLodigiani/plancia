import Link from "next/link";
import { FileText, Layers, Quote } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Empty, Figure, PageHeader } from "@/components/plancia/page-shell";
import { TypeIcon } from "@/components/plancia/type-icon";
import { dataSource } from "@/lib/data";
import { getText, titled } from "@/lib/lang";
import { compact, formatTokens } from "@/lib/documents";
import { hrefDocument } from "@/lib/paths";
import { countCitations } from "@/lib/view";
import { cn } from "@/lib/utils";

export const generateMetadata = () => titled((t) => t.titles.documents);

const ORDERS = ["path", "weight", "citations"] as const;
type Order = (typeof ORDERS)[number];

/** The group of the documents without an area: a key, named on screen. */
const OTHER = "\u0000other";

export default async function Documents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ order?: string }> }) {
  const [{ id }, { order: o }] = await Promise.all([params, searchParams]);
  const order: Order = ORDERS.includes(o as Order) ? (o as Order) : "path";
  const { t: text, lang, locale } = await getText();
  const t = text.documents;
  const src = await dataSource();
  const [documents, items, relations] = await Promise.all([src.documents(id), src.items(id), src.relations(id)]);

  if (documents.length === 0) {
    return (
      <>
        <PageHeader title={text.titles.documents} />
        <Empty>{t.empty}</Empty>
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
        title={text.titles.documents}
        description={t.description}
        actions={
          <nav className="inline-flex rounded-lg border bg-card p-0.5 text-sm" aria-label={t.sort}>
            {ORDERS.map((x) => (
              <Link
                key={x}
                href={x === "path" ? "?" : `?order=${x}`}
                aria-current={order === x ? "true" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-muted-foreground transition-colors hover:text-foreground",
                  order === x && "bg-accent font-medium text-accent-foreground",
                )}
              >
                {t.orders[x]}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label={t.documents} value={rows.length.toLocaleString(locale)} note={t.inAreas(areas.length)} icon={FileText} tone="grey" />
        <Figure label={t.totalWeight} value={compact(totalTokens, lang)} note={t.toReadAll} icon={Layers} tone="grey" />
        <Figure
          label={t.mostCited}
          value={<span className="block truncate text-lg leading-8">{mostCited.title}</span>}
          note={t.citedBySources(mostCited.citedBy)}
          icon={Quote}
          tone="amber"
        />
      </div>

      {areas.map(([area, list]) => (
        <section key={area} className="grid min-w-0 grid-cols-1 gap-2">
          <h2 className="flex items-baseline gap-2 px-1 text-sm font-medium">
            <span className="capitalize">{area === OTHER ? t.other : area}</span>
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
                            <span className="hidden shrink-0 rounded-sm px-1.5 py-px font-mono text-[0.65rem] tracking-wide text-amber-700 uppercase ring-1 ring-amber-300 ring-inset sm:inline" title={t.centralNote}>
                              {t.central}
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[0.7rem] text-muted-foreground">{d.path}</div>
                        <div className="mt-1 flex gap-3 text-xs text-muted-foreground sm:hidden">
                          <span>{formatTokens(d.tokens, lang)}</span>
                          <span>{t.citedByN(d.citedBy)}</span>
                          {d.items > 0 && <span>{t.itemsN(d.items)}</span>}
                        </div>
                      </div>
                      <div className="hidden w-32 shrink-0 sm:block" title={formatTokens(d.tokens, lang)}>
                        <div className="text-right text-xs text-muted-foreground tabular-nums">{formatTokens(d.tokens, lang)}</div>
                        <div className="mt-1 h-1 bg-muted">
                          <div className="h-1 bg-primary/70" style={{ width: `${Math.max(3, (d.tokens / maxWeight) * 100)}%` }} />
                        </div>
                      </div>
                      <div className="hidden w-20 shrink-0 text-right sm:block">
                        <div className={cn("text-sm tabular-nums", d.citedBy >= highlyCited ? "font-semibold text-primary" : "text-muted-foreground")}>{d.citedBy}</div>
                        <div className="text-[0.7rem] text-muted-foreground">{t.citedBy}</div>
                      </div>
                      <div className="hidden w-16 shrink-0 text-right md:block">
                        <div className="text-sm text-muted-foreground tabular-nums">{d.items || "—"}</div>
                        <div className="text-[0.7rem] text-muted-foreground">{t.items}</div>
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
