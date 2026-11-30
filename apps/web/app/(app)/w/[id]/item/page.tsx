import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText, History, Radar } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ItemFields } from "@/components/plancia/item-fields";
import { Empty } from "@/components/plancia/page-shell";
import { GroupList, NodeRow } from "@/components/plancia/radius";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import { TypeIcon, typeName } from "@/components/plancia/type-icon";
import { history } from "@plancia/core";
import { field } from "@/lib/conventions";
import { dataSource, labelsOf } from "@/lib/data";
import type { Lang } from "@/lib/i18n";
import { getText } from "@/lib/lang";
import { plainTitle, readableDate, supersessions, withoutIdPrefix } from "@/lib/work";
import { hrefDocument, hrefItem } from "@/lib/paths";
import { nodeOf, nodesByKey, outgoing, radius } from "@/lib/view";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k = "" } = await searchParams;
  const { t } = await getText();
  return { title: `${k.split(":").slice(1).join(":").split("@")[0] || t.titles.item} · Plancia` };
}

const dateOf = (fields: Record<string, unknown>, lang: Lang) => readableDate(field(fields, "date", "data"), lang);

export default async function ItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { id } = await params;
  const { k } = await searchParams;
  if (!k) notFound();

  const src = await dataSource();
  const { t: text, lang } = await getText();
  const t = text.item;
  const [items, documents, relations, labels] = await Promise.all([src.items(id), src.documents(id), src.relations(id), labelsOf(id)]);
  const item = items.find((o) => o.key === k);
  if (!item) notFound();

  const nodes = nodesByKey(documents, items);
  const { supersededBy, supersedes } = supersessions(relations);
  // The IDs that lead to one card only (superseded rows do not count), for the links in the fields.
  const idKey = new Map<string, string>();
  const doubles = new Set<string>();
  for (const o of items) {
    if (!o.id || supersededBy.has(o.key)) continue;
    if (idKey.has(o.id)) doubles.add(o.id);
    idKey.set(o.id, o.key);
  }
  for (const d of doubles) idKey.delete(d);

  const citedBy = radius(k, relations, nodes);
  const cites = outgoing(k, relations, nodes);
  const containedIn = relations.filter((l) => l.kind === "contains" && l.to === k).map((l) => nodeOf(nodes, l.from));
  const contains = relations.filter((l) => l.kind === "contains" && l.from === k).map((l) => nodeOf(nodes, l.to));
  const entries = citedBy.flatMap((g) => g.entries);
  const fromDocuments = entries.filter((v) => v.node.key.startsWith("doc:")).length;
  const fromItems = entries.length - fromDocuments;
  const occurrences = entries.reduce((n, v) => n + v.relations.length, 0);

  const newer = supersededBy.has(k) ? items.find((o) => o.key === supersededBy.get(k)) : undefined;
  // The whole chain of versions; with it, the single "supersedes" banners are not needed.
  const versions = history(k, items, relations);
  const older = versions.length ? [] : (supersedes.get(k) ?? []).map((c) => items.find((o) => o.key === c)).filter((o) => o !== undefined);
  const title = withoutIdPrefix(plainTitle(item.title), item.id);
  const lines = item.endLine > item.line ? t.lines(item.line, item.endLine) : t.line(item.line);

  return (
    <>
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{typeName(item.type, false, labels, lang)}</span>
          {item.section && <span>· {item.section}</span>}
          {item.area && <span>· {item.area}</span>}
        </div>
        <div className="flex min-w-0 items-start gap-4">
          <TypeIcon type={item.type} size="lg" className="hidden sm:inline-flex" />
          <div className="grid min-w-0 gap-2">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">
              {item.id && <ItemId id={item.id} className="mr-2 align-middle text-xs" />}
              {title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
              <StatusBadge status={item.status} kind={item.kind} />
              <Link href={hrefDocument(id, item.path)} className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground">
                <FileText className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate font-mono text-xs">{item.path}</span>
              </Link>
              <span className="text-xs">{lines}</span>
            </div>
          </div>
        </div>
      </div>

      {newer && (
        <Link
          href={hrefItem(id, newer.key)}
          className="flex items-center gap-3 rounded-md border-l-2 border-l-amber-500 bg-background px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
        >
          <History className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">{t.supersededTitle}</strong> {t.currentIs} {newer.id ? <ItemId id={newer.id} className="bg-white/70" /> : t.theNewer}
            {dateOf(newer.fields, lang) ? t.ofDate(dateOf(newer.fields, lang)!) : ""}
            {newer.status ? ` (${newer.status})` : ""}
            {t.staysForHistory}
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      )}
      {older.map((s) => (
        <Link
          key={s.key}
          href={hrefItem(id, s.key)}
          className="flex items-center gap-3 rounded-md border-l-2 border-l-zinc-700 bg-background px-4 py-3 text-sm text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-50"
        >
          <History className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">{t.supersedes}</strong> {s.id ? `${s.id} ` : ""}
            {dateOf(s.fields, lang) ? t.ofDateShort(dateOf(s.fields, lang)!) : t.earlier}
            {s.status ? ` (${s.status})` : ""}: <span className="line-clamp-1 inline">{withoutIdPrefix(plainTitle(s.title), s.id)}</span>
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      ))}

      {versions.length > 0 && (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-4 text-primary" aria-hidden /> {t.history}
            </CardTitle>
            <CardDescription>{t.historyNote(versions.length)}</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid grid-cols-1">
              {versions.map((v, i) => {
                const here = v.item.key === k;
                const vTitle = withoutIdPrefix(plainTitle(v.item.title), v.item.id);
                return (
                  <li key={v.item.key} className="relative grid min-w-0 grid-cols-[6.5rem_0.75rem_minmax(0,1fr)] gap-3 pb-5 last:pb-0">
                    <span className="pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">{readableDate(v.date ?? undefined, lang) ?? t.undated}</span>
                    <span className="relative flex justify-center">
                      <span className={`mt-1.5 size-2.5 shrink-0 ${v.current ? "bg-foreground" : "bg-zinc-300"}`} aria-hidden />
                      {i < versions.length - 1 && <span className="absolute top-5 bottom-[-0.25rem] w-px bg-border" aria-hidden />}
                    </span>
                    <div className="grid min-w-0 gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <ItemId id={v.item.id} />
                        {here ? (
                          <span className="min-w-0 truncate text-sm font-medium">{vTitle}</span>
                        ) : (
                          <Link href={hrefItem(id, v.item.key)} className="min-w-0 truncate text-sm hover:underline">
                            {vTitle}
                          </Link>
                        )}
                        <StatusBadge status={v.item.status} kind={v.item.kind} />
                        {v.current && <span className="font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase">{t.currentVersion}</span>}
                        {here && !v.current && <span className="font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase">{t.thisVersion}</span>}
                      </div>
                      {v.brought.length > 0 && (
                        <ul className="grid grid-cols-1">
                          {v.brought.map((b) => (
                            <li key={b}>
                              <NodeRow ws={id} node={nodeOf(nodes, b)} />
                            </li>
                          ))}
                        </ul>
                      )}
                      <span className="truncate font-mono text-[0.68rem] text-muted-foreground">
                        {v.item.path}:{v.item.line}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      )}

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radar className="size-4 text-primary" aria-hidden /> {t.radius}
            </CardTitle>
            <CardDescription>
              {occurrences === 0
                ? t.nothingCites
                : t.citedBy([fromDocuments ? t.documentsN(fromDocuments) : "", fromItems ? t.itemsN(fromItems) : ""].filter(Boolean), occurrences)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GroupList ws={id} groups={citedBy} empty={t.nobodyCites} />
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t.fields}</CardTitle>
            </CardHeader>
            <CardContent>
              <ItemFields ws={id} fields={item.fields} title={item.title} idKey={idKey} />
            </CardContent>
          </Card>

          {(item.elsewhere ?? []).map((a) => (
            <Card key={`${a.path}#${a.line}`}>
              <CardHeader>
                <CardTitle>{t.alsoIn}</CardTitle>
                <CardDescription>
                  <Link href={hrefDocument(id, a.path)} className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate font-mono text-xs">{a.path}</span>
                  </Link>{" "}
                  · {t.line(a.line)}
                  {a.section ? ` · ${a.section}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ItemFields ws={id} fields={a.fields} title={item.title} idKey={idKey} />
              </CardContent>
            </Card>
          ))}

          <Card>
            <CardHeader>
              <CardTitle>{t.cites}</CardTitle>
              <CardDescription>{t.citesNote}</CardDescription>
            </CardHeader>
            <CardContent>
              {cites.length ? <GroupList ws={id} groups={cites} empty="" /> : <Empty className="py-5">{t.citesNothing}</Empty>}
            </CardContent>
          </Card>

          {(containedIn.length > 0 || contains.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>{t.structure}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {containedIn.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.containedIn}</h3>
                    <ul>
                      {containedIn.map((n) => (
                        <li key={n.key}>
                          <NodeRow ws={id} node={n} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {contains.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.contains(contains.length)}</h3>
                    <ul>
                      {contains.map((n) => (
                        <li key={n.key}>
                          <NodeRow ws={id} node={n} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
