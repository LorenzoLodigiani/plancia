import Link from "next/link";
import type { Item } from "@plancia/core";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { byArea, ChangeList } from "@/components/plancia/changes";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import { TypeIcon, typeName } from "@/components/plancia/type-icon";
import { ActivityChart, countSubItems, DeadlineLine, FigureRow, Legend, Load, PhaseGrid, squareInfo, TypeStatus, withoutTrailingStatus } from "@/components/plancia/today";
import { blocks, dueOf, isClosed, isInProgress, isOpen, roleOf } from "@/lib/conventions";
import { dataSource, latestOf } from "@/lib/data";
import { activityByDay, countStatuses, deadlineColumns, loadByOwner } from "@/lib/today";
import { hrefItem, hrefWorkspace } from "@/lib/paths";
import { homeOf } from "@/lib/roadmap";
import { requireSession } from "@/lib/supabase";
import { daysLabel, daysTo, names, parseDueDate, startOfYesterday, TIME_ZONE } from "@/lib/view";

export const metadata = { title: "Today · Plancia" };

const ACTIVITY_DAYS = 30;

interface WithDue {
  item: Item;
  date: Date | null;
  days: number | null;
}

function DueLabel({ days, text }: { days: number | null; text: unknown }) {
  if (days === null) return typeof text === "string" ? <span className="truncate text-xs text-muted-foreground">{text}</span> : null;
  const tone = days < 0 ? "text-rose-600" : days <= 7 ? "text-amber-700" : "text-muted-foreground";
  return <span className={`shrink-0 text-xs font-medium tabular-nums ${tone}`}>{daysLabel(days)}</span>;
}

function TaskRow({ ws, entry }: { ws: string; entry: WithDue }) {
  const o = entry.item;
  return (
    <li>
      <Link href={hrefItem(ws, o.key)} className="-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60">
        <ItemId id={o.id} className="w-11 text-center" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{o.title}</span>
          {typeof o.fields.owner === "string" && <span className="block truncate text-xs text-muted-foreground">{o.fields.owner}</span>}
        </span>
        <span className="hidden sm:block"><StatusBadge status={o.status} kind={o.kind} /></span>
        <DueLabel days={entry.days} text={dueOf(o)} />
      </Link>
    </li>
  );
}

export default async function Today({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession();
  const src = await dataSource();
  const today = new Date();
  const yesterday = startOfYesterday(today);
  const [ws, items, documents, relations, latest, recent] = await Promise.all([
    src.workspace(id),
    src.items(id),
    src.documents(id),
    src.relations(id),
    latestOf(id),
    src.commits(id, new Date(today.getTime() - ACTIVITY_DAYS * 86_400_000)),
  ]);
  // Since yesterday at midnight; if nothing changed, the last five, not to leave it empty.
  const sinceYesterday = recent.filter((c) => new Date(c.date) >= yesterday);
  const changes = sinceYesterday.length > 0 ? sinceYesterday : recent.slice(0, 5);
  const areas = byArea(changes, documents);
  const roles = latest?.roles ?? {};
  const role = (type: string) => roleOf(type, roles);
  const tasks = items.filter((o) => role(o.type) === "task" && !isClosed(o));
  const withDue: WithDue[] = tasks.map((o) => {
    const date = parseDueDate(dueOf(o));
    return { item: o, date, days: date ? daysTo(date, today) : null };
  });
  const byDue = (a: WithDue, b: WithDue) =>
    (a.days ?? Infinity) - (b.days ?? Infinity) || (isInProgress(b.item) ? 1 : 0) - (isInProgress(a.item) ? 1 : 0);
  const upcoming = withDue.filter((t) => t.days !== null && t.days <= 14).sort(byDue);
  const overdue = upcoming.filter((t) => t.days! < 0).length;
  const mine = withDue.filter((t) => names(t.item.fields.owner, user.name)).sort(byDue);

  const blockers = items.filter((o) => blocks(o, roles));
  const openDecisions = items.filter((o) => role(o.type) === "decision" && isOpen(o));

  // Registries (people, customers…) have a stage, not a progress: they have their own pages.
  const views = latest?.views ?? [];
  const registryTypes = new Set(views.filter((v) => v.type === "registry").flatMap((v) => v.of));
  const roadmapTypes = new Set(views.filter((v) => v.type === "roadmap").flatMap((v) => v.of));
  // Progress: the steps of the roadmap views; without one, the items with a status that are not tasks,
  // decisions, blockers or registries. By file.
  const isStep = (o: Item) => Boolean(o.status) && !role(o.type) && (roadmapTypes.size > 0 ? roadmapTypes.has(o.type) : !registryTypes.has(o.type));
  const byFile = new Map<string, Item[]>();
  // A step archived elsewhere counts in the phase it came from.
  for (const o of items) if (isStep(o)) byFile.set(homeOf(o), [...(byFile.get(homeOf(o)) ?? []), o]);
  const titles = new Map(documents.map((d) => [d.path, d.title]));
  const labels = latest?.labels ?? {};
  const context = { labels, docTitles: titles, subItems: countSubItems(relations) };
  const progress = [...byFile]
    .map(([path, list]) => ({
      path,
      // "Phase 0 · Foundations — 🟡": the status is already in the squares.
      title: withoutTrailingStatus(titles.get(path) ?? path),
      squares: list.map((o) => squareInfo(id, o, context)),
      count: countStatuses(list),
    }))
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

  // Status at the top: tasks (closed ones too) and every other type with a status, in schema order.
  const taskTypes = [...new Set(items.filter((o) => role(o.type) === "task").map((o) => o.type))];
  const typesWithStatus = [...taskTypes, ...new Set(items.filter((o) => o.status && !role(o.type) && !registryTypes.has(o.type)).map((o) => o.type))];
  const statusByType = typesWithStatus
    .map((t) => ({ type: t, count: countStatuses(items.filter((o) => o.type === t)) }))
    .filter((t) => t.count.total > 0);
  const line = deadlineColumns(withDue, 14);
  const load = loadByOwner(tasks);
  const activity = activityByDay(recent, documents, ACTIVITY_DAYS, today);
  const lastWeek = recent.filter((c) => new Date(c.date).getTime() >= today.getTime() - 7 * 86_400_000).length;

  // Without tasks of your own, the second list shows the other open ones: the first due are already above.
  const alreadyAbove = new Set(upcoming.slice(0, 6).map((t) => t.item.key));
  const taskList = mine.length > 0 ? mine : withDue.filter((t) => !alreadyAbove.has(t.item.key)).sort(byDue);
  const todayText = today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE });
  const firstName = user.name.split(" ")[0];
  const authors = new Set(sinceYesterday.map((c) => c.author));

  return (
    <>
      <PageHeader
        above={`Hi ${firstName}, ${todayText}`}
        title={`Here is where ${ws?.name.replace(/ \(.*\)$/, "") ?? "the project"} stands`}
        description={
          latest
            ? `Index updated on ${new Date(latest.received_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE })}`
            : "The workspace has not been indexed yet."
        }
      />

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>Status</CardTitle>
          <CardAction>
            <Legend className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-5 px-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="grid grid-cols-1 content-start gap-x-8 gap-y-5 sm:grid-cols-2">
            {statusByType.map((t) => (
              <TypeStatus key={t.type} name={typeName(t.type, true, labels)} count={t.count} href={role(t.type) === "task" ? hrefWorkspace(id, "work") : undefined} />
            ))}
          </div>
          <div className="grid grid-cols-1 divide-y border-t lg:border-t-0 lg:border-l lg:pl-6">
            <FigureRow label="Due within 14 days" value={upcoming.length} note={overdue ? `${overdue} already overdue` : "none overdue"} tone={overdue ? "red" : "neutral"} />
            <FigureRow label="Blockers" value={blockers.length} note="blocked tasks and open blockers" tone="red" />
            <FigureRow label="Decisions to take" value={openDecisions.length} note="open" href={hrefWorkspace(id, "decisions")} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>Due soon</CardTitle>
            <CardDescription>
              The next two weeks, one column per day; the overdue ones on the left. Every square is a task, coloured by status.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5">
            <DeadlineLine overdue={line.overdue.map((t) => squareInfo(id, t.item, context))} byDay={line.byDay.map((g) => g.map((t) => squareInfo(id, t.item, context)))} today={today} />
            {upcoming.length ? (
              <ul className="grid grid-cols-1 border-t pt-2">{upcoming.slice(0, 6).map((t) => <TaskRow key={t.item.key} ws={id} entry={t} />)}</ul>
            ) : (
              <Empty>Nothing due in the next two weeks.</Empty>
            )}
            {upcoming.length > 6 && <p className="text-xs text-muted-foreground">And {upcoming.length - 6} more due: they are in the squares and in the task list.</p>}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Who has what</CardTitle>
            <CardDescription>Open tasks by owner; a task of two people counts for both.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4">
            {load.length ? <Load rows={load.slice(0, 10)} /> : <Empty>No open tasks.</Empty>}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {progress.length > 0 && (
          <Card className="min-w-0 lg:col-span-2">
            <CardHeader>
              <CardTitle>Progress</CardTitle>
              <CardDescription>One square per step, in file order. Hover for the title, click for the card.</CardDescription>
            </CardHeader>
            <CardContent>
              <PhaseGrid ws={id} groups={progress} />
            </CardContent>
          </Card>
        )}

        <Card className={progress.length > 0 ? "min-w-0" : "min-w-0 lg:col-span-3"}>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
            <CardDescription>
              {recent.length
                ? `${recent.length} commits in ${ACTIVITY_DAYS} days, ${lastWeek} in the last week. By area of the schema.`
                : `No commits in the last ${ACTIVITY_DAYS} days.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart days={activity.days} areas={activity.areas} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{sinceYesterday.length > 0 || recent.length === 0 ? "What changed since yesterday" : "Latest changes"}</CardTitle>
              <CardDescription>
                {sinceYesterday.length > 0
                  ? `${sinceYesterday.length} ${sinceYesterday.length === 1 ? "commit" : "commits"} by ${authors.size === 1 ? sinceYesterday[0]!.author : `${authors.size} people`}${areas.length ? ` · ${areas.map(([a, n]) => `${a} ${n}`).join(" · ")}` : ""}`
                  : recent.length > 0
                    ? "Nothing since yesterday: here are the latest commits."
                    : "From the history of the repo, at every indexing run."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChangeList ws={id} commits={changes.slice(0, 12)} documents={documents} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{mine.length > 0 ? "Your tasks" : "Other open tasks"}</CardTitle>
              <CardDescription>
                {mine.length > 0
                  ? `Where the owner names ${firstName}, by due date.`
                  : `${taskList.length} without a near due date: the ones in progress first.`}
              </CardDescription>
              <CardAction>
                <Link href={hrefWorkspace(id, "work")} className="text-sm font-medium text-primary hover:underline">Work →</Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {taskList.length ? (
                <ul className="grid grid-cols-1">{taskList.slice(0, 12).map((t) => <TaskRow key={t.item.key} ws={id} entry={t} />)}</ul>
              ) : (
                <Empty>No open tasks.</Empty>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Decisions to take</CardTitle>
              <CardAction>
                <Link href={hrefWorkspace(id, "decisions")} className="text-sm font-medium text-primary hover:underline">All →</Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {openDecisions.length ? (
                <ul className="grid grid-cols-1">
                  {openDecisions.map((d) => (
                    <li key={d.key}>
                      <Link href={hrefItem(id, d.key)} className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-accent/60">
                        <ItemId id={d.id} className="mt-0.5" />
                        <span className="line-clamp-2 text-sm">{d.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No open decisions.</Empty>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>What blocks</CardTitle>
            </CardHeader>
            <CardContent>
              {blockers.length ? (
                <ul className="grid grid-cols-1">
                  {blockers.map((b) => (
                    <li key={b.key}>
                      <Link href={hrefItem(id, b.key)} className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-accent/60">
                        <TypeIcon type={b.type} size="sm" />
                        <ItemId id={b.id} className="mt-0.5" />
                        <span className="line-clamp-2 text-sm">{b.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nothing blocked.</Empty>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
