import Link from "next/link";
import type { DiagnosticCode } from "@plancia/core";
import { Clock, FileText, GitCommitHorizontal, Link2, Shapes } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, Figure, PageHeader } from "@/components/plancia/page-shell";
import { dataSource, latestOf } from "@/lib/data";
import { hrefDocument } from "@/lib/paths";
import { TIME_ZONE } from "@/lib/view";

export const metadata = { title: "Index · Plancia" };

const EXPLANATIONS: Record<DiagnosticCode, string> = {
  "broken-link": "A Markdown link to a file that does not exist in the repo.",
  "ambiguous-id": "An ID that matches more than one item: its citations cannot be attributed.",
  "duplicate-id": "The same ID in different files of the same type.",
  "superseded-id": "The same ID several times in the same file: one row is current, the others are superseded.",
  "item-without-id": "Items without an ID: they are read, but changing them from here will need stable identities.",
  "empty-source": "A type of the schema that finds no files.",
  "source-not-indexed": "The files of a type are left out by the indexed paths.",
  "invalid-yaml": "A YAML front matter that cannot be read.",
  "registry-merged": "Rows in different files that describe the same registry item: they are shown as one card.",
  "unresolved-citation": "An ID cited in the text that matches no item: closed and removed, mistyped, or of a type the schema does not declare.",
};

export default async function Indexing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const src = await dataSource();
  const [ws, latest, documents] = await Promise.all([src.workspace(id), latestOf(id), src.documents(id)]);
  const github = ws && !ws.repo.startsWith("preview/") ? `https://github.com/${ws.repo}` : null;
  const indexed = new Set(documents.map((d) => d.path));

  const byCode = new Map<string, NonNullable<typeof latest>["diagnostics"]>();
  for (const d of latest?.diagnostics ?? []) byCode.set(d.code, [...(byCode.get(d.code) ?? []), d]);
  const groups = [...byCode].sort((a, b) => (a[1][0]!.level === "info" ? 1 : 0) - (b[1][0]!.level === "info" ? 1 : 0) || b[1].length - a[1].length);

  return (
    <>
      <PageHeader
        title="Index"
        description={
          <>
            Rebuilt from scratch at every push to{" "}
            {github ? <a href={`${github}/tree/${ws!.branch}`} className="font-mono text-foreground hover:text-primary" target="_blank" rel="noreferrer">{ws!.repo}@{ws!.branch}</a> : <span className="font-mono">{ws?.repo}</span>}
            . The repo stays the source of truth.
          </>
        }
      />

      {latest ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Figure label="Documents" value={latest.documents.toLocaleString("en-US")} icon={FileText} tone="grey" />
            <Figure label="Items" value={latest.items.toLocaleString("en-US")} icon={Shapes} tone="blue" />
            <Figure label="Relations" value={latest.relations.toLocaleString("en-US")} icon={Link2} tone="grey" />
            <Figure
              label="Last indexing run"
              value={new Date(latest.received_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })}
              note={latest.duration_ms !== null ? `read in ${latest.duration_ms.toLocaleString("en-US")} ms` : undefined}
              icon={Clock}
              tone="green"
            />
          </div>
          {latest.commit_sha && (
            <p className="-mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <GitCommitHorizontal className="size-4" aria-hidden />
              commit{" "}
              {github ? (
                <a href={`${github}/commit/${latest.commit_sha}`} target="_blank" rel="noreferrer" className="font-mono text-foreground hover:text-primary">{latest.commit_sha.slice(0, 7)}</a>
              ) : (
                <span className="font-mono">{latest.commit_sha.slice(0, 7)}</span>
              )}
            </p>
          )}
        </>
      ) : (
        <Empty>Never indexed. It takes a push to the repo with the Plancia workflow, or “Run workflow” on GitHub.</Empty>
      )}

      <Card>
        <CardHeader>
          <CardTitle>To fix in the repo</CardTitle>
          <CardDescription>What the indexer noticed. It is fixed in the files; at the next push it disappears from here.</CardDescription>
        </CardHeader>
        <CardContent>
          {groups.length === 0 ? (
            <Empty>No problems.</Empty>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {groups.map(([code, list]) => (
                <section key={code} className="grid grid-cols-1 gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={list[0]!.level === "info" ? "secondary" : "outline"} className="font-mono">{code}</Badge>
                    <span className="text-sm text-muted-foreground tabular-nums">{list.length}</span>
                  </div>
                  {EXPLANATIONS[code as DiagnosticCode] && <p className="text-sm text-muted-foreground">{EXPLANATIONS[code as DiagnosticCode]}</p>}
                  <ul className="grid grid-cols-1 divide-y rounded-lg border">
                    {list.slice(0, 50).map((d, i) => (
                      <li key={i} className="flex min-w-0 flex-col gap-0.5 px-3 py-2 text-sm sm:flex-row sm:items-baseline sm:gap-3">
                        {d.path &&
                          (indexed.has(d.path) ? (
                            <Link href={hrefDocument(id, d.path)} className="shrink-0 font-mono text-xs text-primary hover:underline">
                              {d.path}{d.line ? `:${d.line}` : ""}
                            </Link>
                          ) : (
                            <span className="shrink-0 font-mono text-xs text-muted-foreground">{d.path}{d.line ? `:${d.line}` : ""}</span>
                          ))}
                        <span className="min-w-0">{d.message}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
