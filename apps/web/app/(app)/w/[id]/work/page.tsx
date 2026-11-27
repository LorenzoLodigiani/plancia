import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { WorkCard } from "@/components/plancia/work-card";
import { FilterRow } from "@/components/plancia/work-filters";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { StatusBadge } from "@/components/plancia/status";
import { typeName } from "@/components/plancia/type-icon";
import { isClosed, roleOf } from "@/lib/conventions";
import { dataSource, latestOf } from "@/lib/data";
import { getText, titled } from "@/lib/lang";
import { columns, distinct, filter, matches, workItems } from "@/lib/work";
import { people } from "@/lib/view";
import { cn } from "@/lib/utils";

export const generateMetadata = () => titled((t) => t.titles.work);

type Query = { view?: string; type?: string; owner?: string; area?: string; closed?: string };

export default async function Work({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  const query = await searchParams;
  const { t: text, lang } = await getText();
  const t = text.work;
  const src = await dataSource();
  const [items, latest] = await Promise.all([src.items(id), latestOf(id)]);
  const role = (type: string) => roleOf(type, latest?.roles);

  // The kanban views declared in the project's schema; ?view=<n> picks one.
  const views = (latest?.views ?? []).filter((v) => v.type === "kanban");
  const view = query.view !== undefined ? (views[Number(query.view)] ?? null) : null;
  const all = view
    ? items.filter((o) => view.of.includes(o.type) && matches(o, view.where))
    : workItems(items, (t) => role(t) === "decision" || role(t) === "blocker");

  const types = distinct(all.map((o) => o.type));
  // By default the first type with the task role, if the project has one; "all" removes the filter. Inside a view, the view decides.
  const type = view || query.type === "all" ? null : (query.type ?? types.find((t) => role(t) === "task") ?? null);
  const ofType = filter(all, { type, owner: null, area: null });
  const owners = distinct(ofType.flatMap((o) => people(o.fields["owner"])));
  const areas = distinct(ofType.map((o) => o.area));
  const owner = query.owner && owners.some((p) => p.toLowerCase() === query.owner!.toLowerCase()) ? query.owner : null;
  const area = query.area && areas.includes(query.area) ? query.area : null;
  const showClosed = query.closed === "1";

  const visible = filter(ofType, { type: null, owner, area });
  const cols = columns(visible, view?.columns ?? "status");
  const today = new Date();

  const href = (change: Partial<Record<keyof Query, string | null>>) => {
    const p = new URLSearchParams();
    const state: Record<keyof Query, string | null> = {
      view: view ? String(views.indexOf(view)) : null,
      type: query.type ?? null,
      owner,
      area,
      closed: showClosed ? "1" : null,
      ...change,
    };
    for (const [k, v] of Object.entries(state)) if (v) p.set(k, v);
    const q = p.toString();
    return `/w/${id}/work${q ? `?${q}` : ""}`;
  };

  const open = visible.filter((o) => !isClosed(o)).length;
  const suffix = `${owner ? ` · ${owner}` : ""}${area ? ` · ${area}` : ""}`;

  return (
    <>
      <PageHeader
        title={view ? view.name : text.titles.work}
        description={
          view
            ? t.viewDescription(visible.length, view.columns, view.where ?? "", suffix)
            : t.description(open, visible.length, type ? typeName(type, true, latest?.labels, lang).toLowerCase() : "", suffix)
        }
      />

      <div className="grid min-w-0 grid-cols-1 gap-2.5 rounded-xl bg-card p-3 ring-1 ring-foreground/8 sm:p-4">
        {views.length > 0 && (
          <FilterRow
            label={t.view}
            options={[
              { name: t.allWork, href: href({ view: null, type: null, owner: null, area: null }), active: view === null },
              ...views.map((v, i) => ({ name: v.name, href: href({ view: String(i), type: null, owner: null, area: null }), active: view === v })),
            ]}
          />
        )}
        {!view && types.length > 1 && (
          <FilterRow
            label={t.type}
            options={[
              { name: text.app.all, href: href({ type: "all", owner: null, area: null }), active: type === null, count: all.length },
              ...types.map((x) => ({ name: typeName(x, true, latest?.labels, lang), href: href({ type: x, owner: null, area: null }), active: type === x, count: all.filter((o) => o.type === x).length })),
            ]}
          />
        )}
        {owners.length > 0 && (
          <FilterRow
            label={t.owner}
            options={[
              { name: text.app.all, href: href({ owner: null }), active: owner === null },
              ...owners.map((p) => ({ name: p, href: href({ owner: p }), active: owner?.toLowerCase() === p.toLowerCase() })),
            ]}
          />
        )}
        {areas.length > 1 && (
          <FilterRow
            label={t.area}
            options={[
              { name: text.app.all, href: href({ area: null }), active: area === null },
              ...areas.map((a) => ({ name: a, href: href({ area: a }), active: area === a })),
            ]}
          />
        )}
      </div>

      {cols.length === 0 ? (
        <Empty>{t.noItems}</Empty>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:-mx-8 md:scroll-px-8 md:px-8">
          {cols.map((c) => {
            const collapsed = c.closed && !showClosed;
            return (
              <section
                key={c.status}
                className={cn("flex w-[min(19rem,82vw)] shrink-0 snap-start flex-col gap-3", collapsed && "w-auto sm:w-44")}
                aria-label={`${c.status}: ${c.items.length}`}
              >
                <header className="flex items-center justify-between gap-2 px-1">
                  <StatusBadge status={c.status} kind={c.kind} />
                  <span className="text-xs text-muted-foreground tabular-nums">{c.items.length}</span>
                </header>
                {collapsed ? (
                  <Link
                    href={href({ closed: "1" })}
                    scroll={false}
                    className="flex items-center justify-between gap-2 rounded-xl border border-dashed bg-card/60 px-3 py-3 text-xs text-muted-foreground hover:bg-card hover:text-foreground"
                  >
                    <span>
                      <span className="font-semibold text-foreground tabular-nums">{c.items.length}</span> {c.status}
                    </span>
                    <span className="inline-flex items-center">
                      {t.show} <ChevronRight className="size-3.5" aria-hidden />
                    </span>
                  </Link>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 rounded-md border border-dashed bg-muted/40 p-2">
                    {c.items.map((o) => (
                      <WorkCard key={o.key} ws={id} item={o} today={today} showType={type === null && types.length > 1} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {showClosed && cols.some((c) => c.closed) && (
            <div className="shrink-0 self-start pt-0.5">
              <Link href={href({ closed: null })} scroll={false} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                {t.collapse}
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}
