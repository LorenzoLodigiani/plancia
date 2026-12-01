import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { parseMarkdown } from "@plancia/core";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DocumentMarkdown } from "@/components/plancia/document-markdown";
import { PageHeader } from "@/components/plancia/page-shell";
import { GroupList, NodeRow } from "@/components/plancia/radius";
import { TypeIcon, typeName } from "@/components/plancia/type-icon";
import { dataSource, labelsOf } from "@/lib/data";
import { getText } from "@/lib/lang";
import { fieldValue, formatTokens, pathFromSegments, tocEntries, withoutFrontMatter } from "@/lib/documents";
import { hrefWorkspace } from "@/lib/paths";
import { countCitations, nodeOf, nodesByKey, outgoing, radius } from "@/lib/view";

export async function generateMetadata({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return { title: `${pathFromSegments(path).split("/").pop()} · Plancia` };
}

export default async function DocumentReader({ params }: { params: Promise<{ id: string; path: string[] }> }) {
  const { id, path: segments } = await params;
  const path = pathFromSegments(segments);
  const src = await dataSource();
  const { t: text, lang } = await getText();
  const t = text.documents;
  const [doc, documents, items, relations, labels] = await Promise.all([src.document(id, path), src.documents(id), src.items(id), src.relations(id), labelsOf(id)]);
  if (!doc) notFound();

  const nodes = nodesByKey(documents, items);
  const indexed = new Set(documents.map((d) => d.path));
  // A file the indexer could not parse (file-not-read) still has its page: without its front matter.
  let frontMatter: Record<string, unknown> | null = null;
  let readable = true;
  try {
    frontMatter = parseMarkdown(doc.content).frontMatter;
  } catch {
    readable = false; // shown as plain text: rendering it would fail the same way
  }
  const toc = tocEntries(doc.headings);
  const inDocument = items.filter((o) => o.path === path).sort((a, b) => a.line - b.line);
  const cites = outgoing(doc.key, relations, nodes);
  const citedBy = radius(doc.key, relations, nodes);
  const citedCount = countCitations(relations).get(doc.key) ?? 0;

  return (
    <>
      <PageHeader
        above={
          <Link href={hrefWorkspace(id, "documents")} className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-4" /> {text.titles.documents}
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            <TypeIcon type={doc.type ?? "document"} size="lg" />
            <span className="min-w-0">{doc.title}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-xs break-all">{doc.path}</span>
            {doc.area && <span className="capitalize">{doc.area}</span>}
            {doc.type && <span>{typeName(doc.type, false, labels, lang)}</span>}
            <span>{formatTokens(doc.tokens, lang)}</span>
            <span>{t.citedByN(citedCount)}</span>
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="min-w-0 gap-0 py-0">
          <CardContent className="min-w-0 px-5 py-6 sm:px-8 sm:py-8">
            {frontMatter && Object.keys(frontMatter).length > 0 && (
              <dl className="mb-8 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-4 py-3 text-sm">
                {Object.entries(frontMatter).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="font-mono text-xs leading-5 text-muted-foreground">{k}</dt>
                    <dd className="min-w-0 break-words">{fieldValue(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {readable ? (
              <DocumentMarkdown ws={id} path={path} text={withoutFrontMatter(doc.content)} indexed={indexed} />
            ) : (
              <pre className="overflow-x-auto font-mono text-xs whitespace-pre-wrap break-all">{doc.content.slice(0, 200_000)}</pre>
            )}
          </CardContent>
        </Card>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto [&>*]:shrink-0">
          {toc.length > 1 && (
            <Card size="sm" className="gap-2">
              <CardHeader>
                <CardTitle className="text-sm">{t.onThisPage}</CardTitle>
              </CardHeader>
              <CardContent>
                <nav>
                  <ul className="grid gap-0.5 text-sm">
                    {toc.map((v) => (
                      <li key={v.slug}>
                        <a href={`#${v.slug}`} className={`block truncate rounded-md py-1 text-muted-foreground hover:text-primary ${v.level === 3 ? "pl-4 text-[0.8rem]" : ""}`}>
                          {v.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </CardContent>
            </Card>
          )}

          {inDocument.length > 0 && (
            <Card size="sm" className="gap-2">
              <CardHeader>
                <CardTitle className="flex items-baseline justify-between text-sm">
                  {t.inDocument} <span className="text-xs font-normal text-muted-foreground tabular-nums">{inDocument.length}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid max-h-80 grid-cols-1 overflow-y-auto pr-1">
                  {inDocument.map((o) => (
                    <li key={o.key}>
                      <NodeRow ws={id} node={nodeOf(nodes, o.key)} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card size="sm" className="gap-2">
            <CardHeader>
              <CardTitle className="text-sm">{t.citedByTitle}</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <GroupList ws={id} groups={citedBy} empty={t.nobodyCites} />
            </CardContent>
          </Card>

          <Card size="sm" className="gap-2">
            <CardHeader>
              <CardTitle className="text-sm">{t.cites}</CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              <GroupList ws={id} groups={cites} empty={t.citesNothing} />
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
