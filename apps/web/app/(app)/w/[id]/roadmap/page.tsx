import Link from "next/link";
import { ArrowUpRight, FileText, Link2, X } from "lucide-react";
import type { Item } from "@plancia/core";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { countSubItems, Legend, SegmentBar, squareInfo } from "@/components/plancia/today";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { Square, SquareGroup } from "@/components/plancia/squares";
import { GroupList } from "@/components/plancia/radius";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import { typeName } from "@/components/plancia/type-icon";
import { dataSource, latestOf } from "@/lib/data";
import { plainTitle, withoutIdPrefix } from "@/lib/work";
import { category, CATEGORY_COLOR, CATEGORY_NAME, countStatuses } from "@/lib/today";
import { hrefDocument, hrefItem, hrefWorkspace } from "@/lib/paths";
import { homeOf, initialPhase, roadmapPhases, type Phase } from "@/lib/roadmap";
import { cn } from "@/lib/utils";
import { nodesByKey, outgoing, radius } from "@/lib/view";

export const metadata = { title: "Roadmap · Plancia" };

const label = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

/** `v` the view, `f` the phase file, `k` the key of the selected step. */
type Query = { v?: string; f?: string; k?: string };

function href(ws: string, p: Query): string {
  const q = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => Boolean(e[1])));
  const s = q.toString();
  return `${hrefWorkspace(ws, "roadmap")}${s ? `?${s}` : ""}`;
}

export default async function Roadmap({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  const query = await searchParams;
  const src = await dataSource();
  const [latest, items, documents, relations] = await Promise.all([latestOf(id), src.items(id), src.documents(id), src.relations(id)]);
  const views = (latest?.views ?? []).filter((v) => v.type === "roadmap");

  if (views.length === 0) {
    return (
      <>
        <PageHeader title="Roadmap" description="The phases of the project, with their steps and everything that cites them." />
        <Empty>
          The project&apos;s schema declares no roadmap. Add one in <code className="font-mono text-xs">.plancia/schema.yaml</code>:
          <pre className="mx-auto mt-3 w-fit rounded-sm border bg-muted px-3 py-2 text-left font-mono text-xs text-foreground">
            {"views:\n  - { name: Roadmap, type: roadmap, of: <type of the steps> }"}
          </pre>
        </Empty>
      </>
    );
  }

  const view = views.find((v) => v.name === query.v) ?? views[0]!;
  const labels = latest?.labels ?? {};
  const phases = roadmapPhases(view, items, documents, relations);
  const phase = phases.find((x) => x.path === query.f) ?? initialPhase(phases);
  const total = countStatuses(phases.flatMap((x) => x.groups.flatMap((g) => g.entries.flatMap((v) => [v.item, ...v.children.map((c) => c.item)]))));
  const pct = total.total ? Math.round((total.done / total.total) * 100) : 0;
  const base: Query = { v: views.length > 1 ? view.name : undefined };

  const nodes = nodesByKey(documents, items);
  const selected = query.k ? items.find((o) => o.key === query.k && homeOf(o) === phase?.path) : undefined;
  const docTitles = new Map(documents.map((d) => [d.path, d.title]));
  const context = { labels, docTitles, subItems: countSubItems(relations) };
  const stepTypes = view.of.map((t) => typeName(t, true, labels)).join(", ");

  return (
    <>
      <PageHeader
        title={view.name}
        description={`${phases.length} phases, ${total.total} steps (${stepTypes.toLowerCase()}): ${pct}% done. Pick a phase, then a step to see what cites it.`}
        actions={
          views.length > 1 ? (
            <div className="flex flex-wrap gap-1.5">
              {views.map((v) => (
                <Link
                  key={v.name}
                  href={href(id, { v: v.name })}
                  className={cn("rounded-sm border px-2.5 py-1 text-xs", v.name === view.name ? "border-zinc-900 bg-zinc-900 text-white" : "hover:bg-accent")}
                >
                  {v.name}
                </Link>
              ))}
            </div>
          ) : undefined
        }
      />

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>Path</CardTitle>
          <CardAction>
            <Legend className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 px-5">
          <SegmentBar count={total} className="h-1.5" />
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {phases.map((x) => (
              <li key={x.path} className="min-w-0">
                <PhaseCard phase={x} active={x.path === phase?.path} href={href(id, { ...base, f: x.path })} />
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {phase && (
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="px-5">
              <div className={label}>{phase.tag ?? "Phase"}</div>
              <CardTitle className="text-lg">{phase.name}</CardTitle>
              <CardDescription>
                {phase.count.done} done out of {phase.count.total}
                {phase.count.inProgress > 0 && ` · ${phase.count.inProgress} in progress`}
                {phase.count.blocked > 0 && ` · ${phase.count.blocked} blocked`}
              </CardDescription>
              <CardAction>
                <Link href={hrefDocument(id, phase.path)} className="inline-flex items-center gap-1 text-sm font-medium hover:underline">
                  <FileText className="size-3.5" aria-hidden /> Document
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-6 px-5">
              {phase.groups.map((g) => (
                <section key={g.section} className="grid min-w-0 grid-cols-1 gap-2">
                  <div className="flex items-center justify-between gap-3 border-b pb-1.5">
                    <h3 className="min-w-0 truncate text-sm font-semibold">{g.section}</h3>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[0.7rem] text-muted-foreground tabular-nums">
                        {g.count.done}/{g.count.total}
                      </span>
                      <SegmentBar count={g.count} className="h-1.5 w-20" />
                    </div>
                  </div>
                  <ul className="grid grid-cols-1">
                    {g.entries.map((v) => (
                      <li key={v.item.key} className="min-w-0">
                        <StepRow o={v.item} links={v.links} active={selected?.key === v.item.key} href={href(id, { ...base, f: phase.path, k: v.item.key })} />
                        {v.children.length > 0 && (
                          <ul className="ml-[0.4rem] grid grid-cols-1 border-l pl-3">
                            {v.children.map(({ item: c, level }) => (
                              <li key={c.key} className="min-w-0" style={{ paddingLeft: `${(level - 1) * 0.9}rem` }}>
                                <StepRow o={c} small active={selected?.key === c.key} href={href(id, { ...base, f: phase.path, k: c.key })} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </CardContent>
          </Card>

          <div className="grid min-w-0 grid-cols-1 gap-6 lg:sticky lg:top-20">
            {selected ? (
              <Detail ws={id} o={selected} close={href(id, { ...base, f: phase.path })} nodes={nodes} relations={relations} items={items} labels={labels} />
            ) : (
              <Card className="min-w-0 gap-4 py-5">
                <CardHeader className="px-5">
                  <CardTitle>What cites the phase</CardTitle>
                  <CardDescription>Documents, tasks and decisions that mention the file of this phase. Pick a step to see its own.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 px-5">
                  <GroupList ws={id} groups={radius(`doc:${phase.path}`, relations, nodes)} empty="Nothing cites the document of this phase." />
                  <div className="grid grid-cols-1 gap-2 border-t pt-4">
                    <span className={label}>All the steps</span>
                    <div className="flex flex-wrap gap-[3px]">
                      <SquareGroup>
                        {phase.groups.flatMap((g) => g.entries.flatMap((v) => [v.item, ...v.children.map((c) => c.item)])).map((o) => (
                          <Square key={o.key} info={{ ...squareInfo(id, o, context), href: href(id, { ...base, f: phase.path, k: o.key }) }} />
                        ))}
                      </SquareGroup>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function PhaseCard({ phase, active, href }: { phase: Phase; active: boolean; href: string }) {
  const pct = phase.count.total ? Math.round((phase.count.done / phase.count.total) * 100) : 0;
  return (
    <Link
      href={href}
      className={cn(
        "grid h-full min-w-0 grid-cols-1 gap-2 rounded-md border bg-card p-3 transition-colors hover:border-zinc-400",
        active && "border-zinc-900 ring-1 ring-zinc-900 hover:border-zinc-900",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn(label, "flex items-center gap-1.5")}>
          <span className={cn("size-2 rounded-full", CATEGORY_COLOR[phase.category])} aria-hidden />
          {phase.tag ?? CATEGORY_NAME[phase.category]}
        </span>
        <span className="text-sm font-semibold tabular-nums">{pct}%</span>
      </div>
      <span className="line-clamp-2 min-h-[2.5em] text-sm leading-tight font-medium">{phase.name}</span>
      <SegmentBar count={phase.count} className="h-1.5" />
      <span className="text-xs text-muted-foreground tabular-nums">
        {phase.count.done}/{phase.count.total}
        {phase.count.inProgress > 0 && ` · ${phase.count.inProgress} in progress`}
        {phase.count.blocked > 0 && <span className="text-rose-600"> · {phase.count.blocked} blocked</span>}
      </span>
    </Link>
  );
}

function StepRow({ o, links, active, href, small }: { o: Item; links?: number; active: boolean; href: string; small?: boolean }) {
  const title = withoutIdPrefix(plainTitle(o.title), o.id);
  return (
    <Link
      href={href}
      scroll={false}
      className={cn("-mx-2 flex min-w-0 items-start gap-2.5 rounded-sm px-2 py-1.5 hover:bg-accent", active && "bg-accent ring-1 ring-zinc-300")}
    >
      <span className={cn("mt-1 shrink-0 rounded-[2px]", small ? "size-2.5" : "size-3", CATEGORY_COLOR[category(o)])} aria-hidden />
      {o.id && <ItemId id={o.id} className="mt-px shrink-0" />}
      <span className={cn("min-w-0 flex-1 line-clamp-2", small ? "text-xs text-muted-foreground" : "text-sm")}>{title}</span>
      {links ? (
        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 font-mono text-[0.68rem] text-muted-foreground" title={`${links} links`}>
          <Link2 className="size-3" aria-hidden />
          {links}
        </span>
      ) : null}
    </Link>
  );
}

function Detail({
  ws,
  o,
  close,
  nodes,
  relations,
  items,
  labels,
}: {
  ws: string;
  o: Item;
  close: string;
  nodes: ReturnType<typeof nodesByKey>;
  relations: Parameters<typeof radius>[1];
  items: Item[];
  labels: Parameters<typeof typeName>[2];
}) {
  const citedBy = radius(o.key, relations, nodes);
  const cites = outgoing(o.key, relations, nodes);
  const parent = relations.find((l) => l.kind === "contains" && l.to === o.key && !l.from.startsWith("doc:"));
  const container = parent ? items.find((x) => x.key === parent.from) : undefined;
  const fields = Object.entries(o.fields).filter(([k, v]) => !["status", "stato", "title", "titolo", "id"].includes(k) && typeof v === "string" && v.trim());
  return (
    <Card className="min-w-0 gap-4 py-5">
      <CardHeader className="px-5">
        <div className={label}>
          {typeName(o.type, false, labels)}
          {o.section && ` · ${o.section}`}
        </div>
        <CardTitle className="text-base leading-snug">
          {o.id && <ItemId id={o.id} className="mr-1.5 align-middle" />}
          {withoutIdPrefix(plainTitle(o.title), o.id)}
        </CardTitle>
        <CardAction>
          <Link href={close} scroll={false} className="inline-flex size-7 items-center justify-center rounded-sm hover:bg-accent" aria-label="Close">
            <X className="size-4" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-5 px-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={o.status} kind={o.kind} />
          <Link href={hrefItem(ws, o.key)} className="inline-flex items-center gap-1 text-xs font-medium hover:underline">
            Full card <ArrowUpRight className="size-3" aria-hidden />
          </Link>
          <span className="font-mono text-[0.68rem] text-muted-foreground">line {o.line}</span>
        </div>
        {container && (
          <p className="text-xs text-muted-foreground">
            Inside: <span className="text-foreground">{withoutIdPrefix(plainTitle(container.title), container.id)}</span>
          </p>
        )}
        {fields.length > 0 && (
          <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
            {fields.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="break-words">{String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        <section className="grid grid-cols-1 gap-2">
          <span className={label}>What cites it</span>
          <GroupList ws={ws} groups={citedBy} empty="Nothing cites it." />
        </section>
        <section className="grid grid-cols-1 gap-2">
          <span className={label}>What it cites</span>
          <GroupList ws={ws} groups={cites} empty="It cites nothing else." />
        </section>
      </CardContent>
    </Card>
  );
}
