import Link from "next/link";
import { Suspense } from "react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { FigureRow, Legend, SegmentBar } from "@/components/plancia/today";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import { SimplePage } from "@/components/plancia/simple-header";
import { Waiting } from "@/components/plancia/waiting";
import { isBlocked } from "@/lib/conventions";
import { dataSource, latestOf } from "@/lib/data";
import { dict, type Dict, type Lang } from "@/lib/i18n";
import { getText, titled } from "@/lib/lang";
import { byCategory, idle, IDLE_DAYS, NO_CATEGORY, projectRow, totals, toWatch, type Project, type ProjectRow, type WatchEntry } from "@/lib/overview";
import { hrefItem, hrefWorkspace } from "@/lib/paths";
import { requireSession } from "@/lib/supabase";
import { recordVisit } from "@/lib/visits";
import { cn } from "@/lib/utils";
import { daysAgo, daysLabel, TIME_ZONE } from "@/lib/view";

export const generateMetadata = () => titled((t) => t.titles.projects);

const COMMIT_DAYS = 30;
const label = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

/** The name without the trailing note in parentheses ("Workshop (preview)" → "Workshop"). */
const shortName = (name: string) => name.replace(/ \(.*\)$/, "");

/** A small number with a label, lit only when it matters. */
function Light({ value, name, tone }: { value: number; name: string; tone: "red" | "amber" | "neutral" }) {
  const lit = value > 0 && tone !== "neutral";
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm px-1.5 font-mono text-[0.68rem] whitespace-nowrap ring-1 ring-inset tabular-nums",
        !lit && "text-muted-foreground ring-border",
        lit && tone === "red" && "text-rose-700 ring-rose-200",
        lit && tone === "amber" && "text-amber-800 ring-amber-200",
      )}
    >
      <span className={cn("font-semibold", value > 0 && "text-foreground", lit && "text-inherit")}>{value}</span>
      {name}
    </span>
  );
}

function ProjectCard({ r, today, t, lang }: { r: ProjectRow; today: Date; t: Dict; lang: Lang }) {
  const o = t.overview;
  const pct = r.tasks.total ? Math.round((r.tasks.done / r.tasks.total) * 100) : null;
  const other = r.tasks.total === 0 ? r.others[0] : undefined;
  const count = other?.count ?? r.tasks;
  const activity = !r.indexed
    ? o.notIndexed
    : r.lastCommit
      ? o.lastCommit(daysAgo(r.lastCommit, today, lang), r.commitsThisWeek)
      : o.noCommits(COMMIT_DAYS);
  return (
    <Link href={hrefWorkspace(r.ws.id)} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full gap-4 py-4 transition-colors group-hover:bg-accent/40">
        <CardHeader className="px-4">
          <CardTitle className="truncate">{shortName(r.ws.name)}</CardTitle>
          <CardDescription className="truncate font-mono text-xs">{r.ws.repo}</CardDescription>
          {idle(r, today) && r.indexed && (
            <CardAction>
              <span className={cn(label, "rounded-sm px-1.5 py-0.5 ring-1 ring-border ring-inset")}>{o.idleBadge}</span>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 px-4">
          {r.noSummary ? (
            <p className="text-xs text-muted-foreground">{o.numbersLater}</p>
          ) : count.total > 0 ? (
            <div className="grid grid-cols-1 gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className={label}>{other ? other.type : o.tasks}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  <span className="text-base font-semibold text-foreground">{pct ?? Math.round((count.done / count.total) * 100)}%</span> {t.of} {count.total}
                </span>
              </div>
              <SegmentBar count={count} className="h-2" />
            </div>
          ) : (
            r.indexed && <p className="text-xs text-muted-foreground">{o.nothingWithStatus}</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <Light value={r.blockers} name={o.lights.blockers} tone="red" />
            <Light value={r.overdue} name={o.lights.overdue} tone="red" />
            <Light value={r.upcoming} name={o.lights.in14} tone="amber" />
            <Light value={r.decisions} name={o.lights.decisions} tone="neutral" />
          </div>
          <p className="truncate text-xs text-muted-foreground">{activity}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function WatchRow({ v, lang }: { v: WatchEntry; lang: Lang }) {
  const tone = v.days !== null && v.days < 0 ? "text-rose-600" : "text-amber-700";
  return (
    <li>
      <Link href={hrefItem(v.ws.id, v.entry.key)} className="-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <ItemId id={v.entry.id} />
            <span className="truncate text-sm">{v.entry.title}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {shortName(v.ws.name)}
            {v.entry.owner ? ` · ${v.entry.owner}` : ""}
          </span>
        </span>
        {v.blocked ? (
          <StatusBadge status={isBlocked(v.entry) ? v.entry.status : dict(lang).category.blocked} kind="blocked" />
        ) : (
          v.days !== null && <span className={cn("shrink-0 text-xs font-medium tabular-nums", tone)}>{daysLabel(v.days, lang)}</span>
        )}
      </Link>
    </li>
  );
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { user } = await requireSession();
  recordVisit(user.id, null);
  const query = await searchParams;
  const { t: text, lang, locale } = await getText();
  const o = text.overview;
  const categoryName = (c: string) => (c === NO_CATEGORY ? o.noCategory : c);
  const src = await dataSource();
  const today = new Date();
  const workspaces = await src.workspaces();
  const projects: Project[] = await Promise.all(
    workspaces.map(async (ws) => {
      const [latest, commits] = await Promise.all([latestOf(ws.id), src.commits(ws.id, new Date(today.getTime() - COMMIT_DAYS * 86_400_000))]);
      return { ws, latest, commits };
    }),
  );

  const all = projects.map((p) => projectRow(p, today));
  const groups = byCategory(all);
  const chosen = query.category && groups.some(([c]) => c === query.category) ? query.category : null;
  const inChosen = (category: string | null) => !chosen || (category ?? NO_CATEGORY) === chosen;
  const rows = all.filter((r) => inChosen(r.category));
  const visible = groups.filter(([c]) => !chosen || c === chosen);
  const t = totals(rows, today);
  const entries = toWatch(projects.filter((p) => inChosen(p.latest?.category ?? null)), today);
  const todayText = today.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE });

  if (workspaces.length === 0) {
    return (
      <SimplePage>
        <h1 className="text-2xl font-semibold tracking-tight">{text.titles.projects}</h1>
        <Card>
          <CardHeader>
            <CardTitle>{o.noProjects}</CardTitle>
            <CardDescription>
              {user.isAdmin ? (
                <>
                  {o.createOne}{" "}
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">npm run admin -w @plancia/web -- link &lt;name&gt; &lt;owner/repo&gt; &lt;email&gt;</code>.
                </>
              ) : (
                o.askAccess
              )}
            </CardDescription>
          </CardHeader>
        </Card>
      </SimplePage>
    );
  }

  const filter = (name: string, value: string | null) => (
    <Link
      key={name}
      href={value ? `/?category=${encodeURIComponent(value)}` : "/"}
      className={cn(
        "inline-flex h-7 items-center rounded-sm border px-2.5 font-mono text-[0.7rem] tracking-wider uppercase",
        chosen === value ? "border-foreground bg-foreground text-background" : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {categoryName(name)}
    </Link>
  );

  return (
    <SimplePage wide>
      <PageHeader
        above={o.hi(user.name.split(" ")[0]!, todayText)}
        title={o.title(rows.length)}
        description={o.description}
      />

      {groups.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {filter(o.all, null)}
          {groups.map(([c]) => filter(c, c))}
        </div>
      )}

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>{o.together}</CardTitle>
          <CardAction>
            <Legend className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-4 px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="grid grid-cols-1 content-start gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className={label}>{o.allTasks}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                <span className="text-lg font-semibold tracking-tight text-foreground">{t.tasks.total ? Math.round((t.tasks.done / t.tasks.total) * 100) : 0}%</span> {text.of} {t.tasks.total}
              </span>
            </div>
            <SegmentBar count={t.tasks} className="h-2.5" />
            <p className="text-xs text-muted-foreground tabular-nums">
              {o.openInProgress(t.tasks.total - t.tasks.done, t.tasks.inProgress)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 border-t sm:grid-cols-3 lg:border-t-0 lg:border-l lg:pl-6">
            <FigureRow label={o.blockers} value={t.blockers} note={o.blockersNote} tone="red" />
            <FigureRow label={o.overdue} value={t.overdue} note={o.overdueNote} tone="red" />
            <FigureRow label={o.in14} value={t.upcoming} note={o.in14Note} />
            <FigureRow label={o.decisions} value={t.decisions} note={o.decisionsNote} />
            <FigureRow label={o.idle} value={t.idle} note={o.idleNote(IDLE_DAYS)} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6 lg:col-span-2">
          {visible.map(([category, list]) => (
            <section key={category} className="grid grid-cols-1 gap-3">
              {groups.length > 1 && <h2 className={label}>{categoryName(category)} · {list.length}</h2>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {list.map((r) => <ProjectCard key={r.ws.id} r={r} today={today} t={text} lang={lang} />)}
              </div>
            </section>
          ))}
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          {/* GitHub is asked while the page is already on screen. */}
          <Suspense fallback={<p className="text-xs text-muted-foreground">{text.waiting.loading}</p>}>
            <Waiting workspaces={workspaces.filter((w) => rows.some((r) => r.ws.id === w.id))} admin={user.isAdmin} lang={lang} />
          </Suspense>
          <Card className="min-w-0 content-start">
            <CardHeader>
              <CardTitle>{o.toWatch}</CardTitle>
              <CardDescription>{o.toWatchNote}</CardDescription>
            </CardHeader>
            <CardContent>
              {entries.length ? (
                <ul className="grid grid-cols-1">{entries.slice(0, 20).map((v) => <WatchRow key={`${v.ws.id}|${v.entry.key}`} v={v} lang={lang} />)}</ul>
              ) : (
                <Empty>{o.nothingToWatch}</Empty>
              )}
              {entries.length > 20 && <p className="mt-3 text-xs text-muted-foreground">{o.more(entries.length - 20)}</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </SimplePage>
  );
}
