import Link from "next/link";
import { Search } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { GroupList, NodeRow } from "@/components/plancia/radius";
import { TypeIcon } from "@/components/plancia/type-icon";
import { dataSource } from "@/lib/data";
import { getText, titled } from "@/lib/lang";
import { hrefDocument } from "@/lib/paths";
import { excerpt, nodesByKey, radius } from "@/lib/view";

export const generateMetadata = () => titled((t) => t.titles.search);

/** Highlights the searched word inside an excerpt. */
function Highlighted({ text, query }: { text: string; query: string }) {
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (i === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-amber-100 px-0.5 text-amber-950">{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}

export default async function SearchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const { id } = await params;
  const q = ((await searchParams).q ?? "").trim();
  const src = await dataSource();
  const { t: text } = await getText();
  const t = text.search;

  const field = (
    <form action={`/w/${id}/search`} role="search" className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        name="q"
        defaultValue={q}
        autoFocus={!q}
        placeholder={t.placeholder}
        aria-label={text.app.searchLabel}
        className="h-12 w-full rounded-xl border bg-card pr-4 pl-12 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
      />
    </form>
  );

  if (!q) {
    return (
      <>
        <PageHeader title={text.titles.search} description={t.description} />
        {field}
      </>
    );
  }

  const [documents, items, relations, found] = await Promise.all([src.documents(id), src.items(id), src.relations(id), src.searchDocuments(id, q)]);
  const nodes = nodesByKey(documents, items);
  const ql = q.toLowerCase();

  const byId = items.filter((o) => o.id?.toLowerCase() === ql);
  const byTitle = items.filter((o) => !byId.includes(o) && o.title.toLowerCase().includes(ql)).slice(0, 40);
  const unresolvedKey = byId.length === 0 ? (relations.find((l) => l.to.toLowerCase() === `id:${ql}`)?.to ?? null) : null;
  const results = found
    .map((d) => ({ d, occurrences: d.content.toLowerCase().split(ql).length - 1, excerpt: excerpt(d.content, q) }))
    .sort((a, b) => b.occurrences - a.occurrences);
  const total = byId.length + byTitle.length + results.length + (unresolvedKey ? 1 : 0);

  return (
    <>
      <PageHeader title={text.titles.search} description={t.results(total, q)} />
      {field}

      {byId.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{byId.length === 1 ? t.item(byId[0]!.id!) : t.itemsWithId(q)}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1">
              {byId.map((o) => (
                <li key={o.key}><NodeRow ws={id} node={nodes.get(o.key)!} /></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {unresolvedKey && (
        <Card>
          <CardHeader>
            <CardTitle>{t.unresolved(q.toUpperCase())}</CardTitle>
            <CardDescription>{t.unresolvedNote}</CardDescription>
          </CardHeader>
          <CardContent>
            <GroupList ws={id} groups={radius(unresolvedKey, relations, nodes)} empty={t.noCitations} />
          </CardContent>
        </Card>
      )}

      {byTitle.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t.items}</CardTitle>
            <CardDescription>{t.inTitle(byTitle.length, q)}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1">
              {byTitle.map((o) => (
                <li key={o.key}><NodeRow ws={id} node={nodes.get(o.key)!} /></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {results.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t.documents}</CardTitle>
            <CardDescription>{t.contain(results.length, q)}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1 gap-1">
              {results.map(({ d, occurrences, excerpt: e }) => (
                <li key={d.key}>
                  <Link href={hrefDocument(id, d.path)} className="-mx-2 flex min-w-0 gap-3 rounded-lg px-2 py-2.5 hover:bg-accent/60">
                    <TypeIcon type={d.type ?? "document"} size="sm" className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium">{d.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{occurrences > 0 ? `${occurrences}×` : t.titleOnly}</span>
                      </span>
                      <span className="block truncate font-mono text-[0.7rem] text-muted-foreground">{d.path}</span>
                      {e && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground"><Highlighted text={e} query={q} /></span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {total === 0 && <Empty>{t.none(q)}</Empty>}
    </>
  );
}
