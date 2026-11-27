import Link from "next/link";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { FigureRow, Legend, SegmentBar } from "@/components/plancia/today";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import { SimplePage } from "@/components/plancia/simple-header";
import { isBlocked } from "@/lib/conventions";
import { dataSource, latestOf } from "@/lib/data";
import { byCategory, idle, IDLE_DAYS, NO_CATEGORY, projectRow, totals, toWatch, type Project, type ProjectRow, type WatchEntry } from "@/lib/overview";
import { hrefItem, hrefWorkspace } from "@/lib/paths";
import { requireSession } from "@/lib/supabase";
import { recordVisit } from "@/lib/visits";
import { cn } from "@/lib/utils";
import { daysAgo, daysLabel, TIME_ZONE } from "@/lib/view";

export const metadata = { title: "Projects · Plancia" };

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

function ProjectCard({ r, today }: { r: ProjectRow; today: Date }) {
  const pct = r.tasks.total ? Math.round((r.tasks.done / r.tasks.total) * 100) : null;
  const other = r.tasks.total === 0 ? r.others[0] : undefined;
  const count = other?.count ?? r.tasks;
  const activity = !r.indexed
    ? "not indexed yet"
    : r.lastCommit
      ? `last commit ${daysAgo(r.lastCommit, today)} · ${r.commitsThisWeek} in 7 days`
      : `no commits in ${COMMIT_DAYS} days`;
  return (
    <Link href={hrefWorkspace(r.ws.id)} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full gap-4 py-4 transition-colors group-hover:bg-accent/40">
        <CardHeader className="px-4">
          <CardTitle className="truncate">{shortName(r.ws.name)}</CardTitle>
          <CardDescription className="truncate font-mono text-xs">{r.ws.repo}</CardDescription>
          {idle(r, today) && r.indexed && (
            <CardAction>
              <span className={cn(label, "rounded-sm px-1.5 py-0.5 ring-1 ring-border ring-inset")}>idle</span>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 px-4">
          {r.noSummary ? (
            <p className="text-xs text-muted-foreground">The numbers arrive with the next indexing run (a push to the repo).</p>
          ) : count.total > 0 ? (
            <div className="grid grid-cols-1 gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className={label}>{other ? other.type : "tasks"}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  <span className="text-base font-semibold text-foreground">{pct ?? Math.round((count.done / count.total) * 100)}%</span> of {count.total}
                </span>
              </div>
              <SegmentBar count={count} className="h-2" />
            </div>
          ) : (
            r.indexed && <p className="text-xs text-muted-foreground">Nothing with a status, for now.</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <Light value={r.blockers} name="blockers" tone="red" />
            <Light value={r.overdue} name="overdue" tone="red" />
            <Light value={r.upcoming} name="in 14 d" tone="amber" />
            <Light value={r.decisions} name="decisions" tone="neutral" />
          </div>
          <p className="truncate text-xs text-muted-foreground">{activity}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function WatchRow({ v }: { v: WatchEntry }) {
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
          <StatusBadge status={isBlocked(v.entry) ? v.entry.status : "blocked"} kind="blocked" />
        ) : (
          v.days !== null && <span className={cn("shrink-0 text-xs font-medium tabular-nums", tone)}>{daysLabel(v.days)}</span>
        )}
      </Link>
    </li>
  );
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { user } = await requireSession();
  recordVisit(user.id, null);
  const query = await searchParams;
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
  const todayText = today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE });

  if (workspaces.length === 0) {
    return (
      <SimplePage>
        <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
        <Card>
          <CardHeader>
            <CardTitle>No projects yet</CardTitle>
            <CardDescription>
              {user.isAdmin ? (
                <>
                  Create one with the admin script:{" "}
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">npm run admin -w @plancia/web -- link &lt;name&gt; &lt;owner/repo&gt; &lt;email&gt;</code>.
                </>
              ) : (
                "Ask the administrator to give you access to a project."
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
      {name}
    </Link>
  );

  return (
    <SimplePage wide>
      <PageHeader
        above={`Hi ${user.name.split(" ")[0]}, ${todayText}`}
        title={rows.length === 1 ? "Your project" : `Your ${rows.length} projects`}
        description="Where they stand, what blocks and what is due, for all projects together. Click a project to enter."
      />

      {groups.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {filter("all", null)}
          {groups.map(([c]) => filter(c, c))}
        </div>
      )}

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>Together</CardTitle>
          <CardAction>
            <Legend className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-4 px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="grid grid-cols-1 content-start gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className={label}>Tasks of all projects</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                <span className="text-lg font-semibold tracking-tight text-foreground">{t.tasks.total ? Math.round((t.tasks.done / t.tasks.total) * 100) : 0}%</span> of {t.tasks.total}
              </span>
            </div>
            <SegmentBar count={t.tasks} className="h-2.5" />
            <p className="text-xs text-muted-foreground tabular-nums">
              {t.tasks.total - t.tasks.done} open · {t.tasks.inProgress} in progress
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 border-t sm:grid-cols-3 lg:border-t-0 lg:border-l lg:pl-6">
            <FigureRow label="Blockers" value={t.blockers} note="blocked tasks and blockers" tone="red" />
            <FigureRow label="Overdue" value={t.overdue} note="open tasks" tone="red" />
            <FigureRow label="In 14 days" value={t.upcoming} note="due" />
            <FigureRow label="Decisions" value={t.decisions} note="to take" />
            <FigureRow label="Idle" value={t.idle} note={`no commits for ${IDLE_DAYS} days`} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6 lg:col-span-2">
          {visible.map(([category, list]) => (
            <section key={category} className="grid grid-cols-1 gap-3">
              {groups.length > 1 && <h2 className={label}>{category} · {list.length}</h2>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {list.map((r) => <ProjectCard key={r.ws.id} r={r} today={today} />)}
              </div>
            </section>
          ))}
        </div>

        <Card className="min-w-0 content-start">
          <CardHeader>
            <CardTitle>To watch</CardTitle>
            <CardDescription>First what blocks, then the deadlines of the next two weeks, the overdue ones included.</CardDescription>
          </CardHeader>
          <CardContent>
            {entries.length ? (
              <ul className="grid grid-cols-1">{entries.slice(0, 20).map((v) => <WatchRow key={`${v.ws.id}|${v.entry.key}`} v={v} />)}</ul>
            ) : (
              <Empty>Nothing blocked and nothing due.</Empty>
            )}
            {entries.length > 20 && <p className="mt-3 text-xs text-muted-foreground">And {entries.length - 20} more: you find them in each project&apos;s Today.</p>}
          </CardContent>
        </Card>
      </div>
    </SimplePage>
  );
}
