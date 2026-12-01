import Link from "next/link";
import { diagnosticText, type DiagnosticCode } from "@plancia/core";
import { Clock, FileText, GitCommitHorizontal, Link2, Shapes } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, Figure, PageHeader } from "@/components/plancia/page-shell";
import { dataSource, latestOf } from "@/lib/data";
import { getText, titled } from "@/lib/lang";
import { hrefDocument } from "@/lib/paths";
import { TIME_ZONE } from "@/lib/view";

export const generateMetadata = () => titled((t) => t.titles.index);

export default async function Indexing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const src = await dataSource();
  const { t: text, lang, locale } = await getText();
  const t = text.indexing;
  const EXPLANATIONS = t.explanations;
  const [ws, latest, documents] = await Promise.all([src.workspace(id), latestOf(id), src.documents(id)]);
  const github = ws && !ws.repo.startsWith("preview/") ? `https://github.com/${ws.repo}` : null;
  const indexed = new Set(documents.map((d) => d.path));

  const byCode = new Map<string, NonNullable<typeof latest>["diagnostics"]>();
  for (const d of latest?.diagnostics ?? []) byCode.set(d.code, [...(byCode.get(d.code) ?? []), d]);
  const groups = [...byCode].sort((a, b) => (a[1][0]!.level === "info" ? 1 : 0) - (b[1][0]!.level === "info" ? 1 : 0) || b[1].length - a[1].length);

  return (
    <>
      <PageHeader
        title={text.titles.index}
        description={
          <>
            {t.rebuilt}{" "}
            {github ? <a href={`${github}/tree/${ws!.branch}`} className="font-mono text-foreground hover:text-primary" target="_blank" rel="noreferrer">{ws!.repo}@{ws!.branch}</a> : <span className="font-mono">{ws?.repo}</span>}
            {t.truth}
          </>
        }
      />

      {ws?.index_error && (
        <Card className="ring-1 ring-rose-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-rose-700">
              <span className="size-2 rounded-[1px] bg-rose-500" aria-hidden />
              {t.failedTitle}
            </CardTitle>
            <CardDescription>
              {t.failedNote(
                ws.index_error_at ? new Date(ws.index_error_at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE }) : "—",
                (ws.index_error_commit ?? "").slice(0, 7) || "—",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-sm bg-muted/60 p-3 font-mono text-xs whitespace-pre-wrap">{ws.index_error}</pre>
          </CardContent>
        </Card>
      )}

      {latest ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Figure label={t.documents} value={latest.documents.toLocaleString(locale)} icon={FileText} tone="grey" />
            <Figure label={t.items} value={latest.items.toLocaleString(locale)} icon={Shapes} tone="blue" />
            <Figure label={t.relations} value={latest.relations.toLocaleString(locale)} icon={Link2} tone="grey" />
            <Figure
              label={t.last}
              value={new Date(latest.received_at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })}
              note={latest.duration_ms !== null ? t.readIn(latest.duration_ms.toLocaleString(locale)) : undefined}
              icon={Clock}
              tone="green"
            />
          </div>
          {latest.commit_sha && (
            <p className="-mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <GitCommitHorizontal className="size-4" aria-hidden />
              {t.commit}{" "}
              {github ? (
                <a href={`${github}/commit/${latest.commit_sha}`} target="_blank" rel="noreferrer" className="font-mono text-foreground hover:text-primary">{latest.commit_sha.slice(0, 7)}</a>
              ) : (
                <span className="font-mono">{latest.commit_sha.slice(0, 7)}</span>
              )}
            </p>
          )}
        </>
      ) : (
        <Empty>{t.never}</Empty>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t.toFix}</CardTitle>
          <CardDescription>{t.toFixNote}</CardDescription>
        </CardHeader>
        <CardContent>
          {groups.length === 0 ? (
            <Empty>{t.noProblems}</Empty>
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
                        <span className="min-w-0">{diagnosticText(d, lang)}</span>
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
