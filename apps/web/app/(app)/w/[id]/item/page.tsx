import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText, History, Radar } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ItemFields } from "@/components/plancia/item-fields";
import { Empty } from "@/components/plancia/page-shell";
import { GroupList, NodeRow } from "@/components/plancia/radius";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import { TypeIcon, typeName } from "@/components/plancia/type-icon";
import { field } from "@/lib/conventions";
import { dataSource, labelsOf } from "@/lib/data";
import { plainTitle, readableDate, supersessions, withoutIdPrefix } from "@/lib/work";
import { hrefDocument, hrefItem } from "@/lib/paths";
import { nodeOf, nodesByKey, outgoing, radius } from "@/lib/view";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k = "" } = await searchParams;
  return { title: `${k.split(":").slice(1).join(":").split("@")[0] || "Item"} · Plancia` };
}

const dateOf = (fields: Record<string, unknown>) => readableDate(field(fields, "date", "data"));

export default async function ItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { id } = await params;
  const { k } = await searchParams;
  if (!k) notFound();

  const src = await dataSource();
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
  const older = (supersedes.get(k) ?? []).map((c) => items.find((o) => o.key === c)).filter((o) => o !== undefined);
  const title = withoutIdPrefix(plainTitle(item.title), item.id);
  const lines = item.endLine > item.line ? `lines ${item.line}–${item.endLine}` : `line ${item.line}`;

  return (
    <>
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{typeName(item.type, false, labels)}</span>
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
            <strong className="font-semibold">Superseded.</strong> The current version is {newer.id ? <ItemId id={newer.id} className="bg-white/70" /> : "the newer one"}
            {dateOf(newer.fields) ? ` of ${dateOf(newer.fields)}` : ""}
            {newer.status ? ` (${newer.status})` : ""}: this row stays for the history.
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
            <strong className="font-semibold">Supersedes</strong> {s.id ? `${s.id} ` : ""}
            {dateOf(s.fields) ? `of ${dateOf(s.fields)}` : "an earlier version"}
            {s.status ? ` (${s.status})` : ""}: <span className="line-clamp-1 inline">{withoutIdPrefix(plainTitle(s.title), s.id)}</span>
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      ))}

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radar className="size-4 text-primary" aria-hidden /> Radius
            </CardTitle>
            <CardDescription>
              {occurrences === 0
                ? "Nothing cites it: if it changes, there is nothing else to review."
                : `Cited by ${[
                    fromDocuments ? `${fromDocuments} ${fromDocuments === 1 ? "document" : "documents"}` : "",
                    fromItems ? `${fromItems} ${fromItems === 1 ? "item" : "items"}` : "",
                  ]
                    .filter(Boolean)
                    .join(" and ")}, ${occurrences} ${occurrences === 1 ? "time" : "times"}: if it changes, this is what to reread.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GroupList ws={id} groups={citedBy} empty="No document or item cites it." />
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Fields</CardTitle>
            </CardHeader>
            <CardContent>
              <ItemFields ws={id} fields={item.fields} title={item.title} idKey={idKey} />
            </CardContent>
          </Card>

          {(item.elsewhere ?? []).map((a) => (
            <Card key={`${a.path}#${a.line}`}>
              <CardHeader>
                <CardTitle>Also in</CardTitle>
                <CardDescription>
                  <Link href={hrefDocument(id, a.path)} className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate font-mono text-xs">{a.path}</span>
                  </Link>{" "}
                  · line {a.line}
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
              <CardTitle>Cites</CardTitle>
              <CardDescription>What this item mentions.</CardDescription>
            </CardHeader>
            <CardContent>
              {cites.length ? <GroupList ws={id} groups={cites} empty="" /> : <Empty className="py-5">It cites nothing else.</Empty>}
            </CardContent>
          </Card>

          {(containedIn.length > 0 || contains.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>Structure</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {containedIn.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Contained in</h3>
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
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Contains {contains.length}</h3>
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
