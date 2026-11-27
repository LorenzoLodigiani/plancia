import Link from "next/link";
import type { Item, Relation } from "@plancia/core";
import { dueOf } from "@plancia/core/conventions";
import type { Labels } from "@/lib/data";
import type { Lang } from "@/lib/i18n";
import { getText } from "@/lib/lang";
import { cn } from "@/lib/utils";
import { category, CATEGORIES, CATEGORY_COLOR, NO_OWNER, OTHER_AREA, OUTSIDE_INDEX, type ActivityDay, type Count } from "@/lib/today";
import { hrefDocument, hrefItem } from "@/lib/paths";
import { plain, TIME_ZONE } from "@/lib/view";
import { Square, SquareGroup, type SquareInfo } from "./squares";
import { typeName } from "./type-icon";

/** The visual pieces of Today and of the Roadmap: status bars, squares, deadline line, activity, load. */

const label = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

/** The title of a phase file without the trailing status: "Phase 0 · Foundations — 🟡" → "Phase 0 · Foundations". */
export const withoutTrailingStatus = (title: string) => title.replace(/\s*[—–-]\s*[\p{Extended_Pictographic}⬜✅⛔️]+\s*$/u, "");

/** What the card of a square shows, computed on the server. */
export function squareInfo(
  ws: string,
  o: Item,
  { labels, docTitles, subItems, lang }: { labels?: Labels; docTitles: Map<string, string>; subItems?: Map<string, number>; lang?: Lang },
): SquareInfo {
  const due = dueOf(o);
  return {
    key: o.key,
    href: hrefItem(ws, o.key),
    id: o.id,
    title: plain(o.title),
    status: o.status,
    category: category(o),
    type: typeName(o.type, false, labels, lang),
    section: o.section ?? null,
    document: withoutTrailingStatus(docTitles.get(o.path) ?? o.path),
    owner: typeof o.fields.owner === "string" ? o.fields.owner : undefined,
    due: typeof due === "string" ? due : undefined,
    subItems: subItems?.get(o.key),
  };
}

/** How many sub-items (`contains` relations between items) every item has. */
export function countSubItems(relations: Relation[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of relations) if (l.kind === "contains" && !l.from.startsWith("doc:")) m.set(l.from, (m.get(l.from) ?? 0) + 1);
  return m;
}

/** A bar split by category, as wide as the total (or as `scale`, to compare several bars). */
export async function SegmentBar({ count, scale, className }: { count: Count; scale?: number; className?: string }) {
  const { t } = await getText();
  const base = scale ?? count.total;
  return (
    <div className={cn("flex h-2 overflow-hidden rounded-[2px] bg-zinc-100", className)} role="img" aria-label={CATEGORIES.map((c) => `${count[c]} ${t.category[c]}`).join(", ")}>
      {base > 0 &&
        CATEGORIES.map((c) =>
          count[c] > 0 ? (
            <span key={c} className={cn("h-full border-r border-card last:border-r-0", CATEGORY_COLOR[c])} style={{ width: `${(count[c] / base) * 100}%` }} title={`${count[c]} ${t.category[c]}`} />
          ) : null,
        )}
    </div>
  );
}

export async function Legend({ className }: { className?: string }) {
  const { t } = await getText();
  return (
    <div className={cn("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {CATEGORIES.map((c) => (
        <span key={c} className={cn(label, "flex items-center gap-1.5")}>
          <span className={cn("size-2 rounded-[1px]", CATEGORY_COLOR[c])} aria-hidden />
          {t.category[c]}
        </span>
      ))}
    </div>
  );
}

const FIGURE_TONE: Partial<Record<keyof Count, string>> = {
  done: "text-emerald-600",
  inProgress: "text-amber-600",
  blocked: "text-rose-600",
};

/** The status of a type: name, percentage done, bar and numbers by category. Compact. */
export async function TypeStatus({ name, count, href }: { name: string; count: Count; href?: string }) {
  const { t } = await getText();
  const pct = count.total ? Math.round((count.done / count.total) * 100) : 0;
  const title = <span className={label}>{name}</span>;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <div className="flex items-baseline justify-between gap-3">
        {href ? <Link href={href} className="hover:underline">{title}</Link> : title}
        <span className="text-xs text-muted-foreground tabular-nums">
          <span className="text-lg font-semibold tracking-tight text-foreground">{pct}%</span> {t.of} {count.total}
        </span>
      </div>
      <SegmentBar count={count} className="h-2.5" />
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
        {CATEGORIES.map((c) => (
          <span key={c}>
            <span className={cn("font-medium text-foreground", count[c] > 0 && FIGURE_TONE[c])}>{count[c]}</span> {t.category[c]}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A number in a compact row: label, figure, note. For the right column of the Status card. */
export function FigureRow({ label: name, value, note, tone, href }: { label: string; value: number; note?: string; tone?: "red" | "neutral"; href?: string }) {
  const body = (
    <>
      <span className="min-w-0">
        <span className={cn(label, "block truncate")}>{name}</span>
        {note && <span className="block truncate text-xs text-muted-foreground">{note}</span>}
      </span>
      <span className={cn("text-2xl font-semibold tracking-tight tabular-nums", tone === "red" && value > 0 && "text-rose-600")}>{value}</span>
    </>
  );
  const classes = "flex items-center justify-between gap-3 py-2.5";
  return href ? (
    <Link href={href} className={cn(classes, "-mx-2 rounded-sm px-2 hover:bg-accent")}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

/** One phase file per row: one square per step, in file order. */
export async function PhaseGrid({ ws, groups }: { ws: string; groups: { path: string; title: string; squares: SquareInfo[]; count: Count }[] }) {
  const { t } = await getText();
  return (
    <SquareGroup>
      <ul className="grid grid-cols-1 gap-4">
        {groups.map((g) => (
          <li key={g.path} className="grid min-w-0 grid-cols-1 gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={hrefDocument(ws, g.path)} className="truncate text-sm font-medium hover:underline">{g.title}</Link>
              <span className="shrink-0 font-mono text-[0.7rem] text-muted-foreground tabular-nums">
                {g.count.blocked > 0 && <span className="text-rose-600">{t.today.blockedCount(g.count.blocked)}</span>}
                {g.count.done}/{g.count.total}
              </span>
            </div>
            <div className="flex flex-wrap gap-[3px]">
              {g.squares.map((q) => <Square key={q.key} info={q} />)}
            </div>
          </li>
        ))}
      </ul>
    </SquareGroup>
  );
}

const MAX_STACK = 5;

function Stack({ entries, overdue }: { entries: SquareInfo[]; overdue?: boolean }) {
  return (
    <div className="flex flex-col-reverse items-center gap-[3px]">
      {entries.slice(0, MAX_STACK).map((q) => (
        <Square key={q.key} info={q} className={cn("size-3.5", overdue && "ring-1 ring-rose-500 ring-offset-1 ring-offset-card")} />
      ))}
      {entries.length > MAX_STACK && <span className="font-mono text-[0.6rem] leading-none text-muted-foreground">+{entries.length - MAX_STACK}</span>}
    </div>
  );
}

/** The next two weeks: one column per day, tasks as squares, the overdue ones on the left. */
export async function DeadlineLine({ overdue, byDay, today }: { overdue: SquareInfo[]; byDay: SquareInfo[][]; today: Date }) {
  const { t, locale } = await getText();
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(locale, { timeZone: TIME_ZONE, ...o });
  const height = { minHeight: `${MAX_STACK * 1.1}rem` };
  return (
    <SquareGroup>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="grid grid-rows-[1fr_auto] gap-1.5 border-r border-dashed pr-2">
          <div className="flex items-end justify-center" style={height}>
            <Stack entries={overdue} overdue />
          </div>
          <div className="text-center font-mono text-[0.6rem] text-rose-600 uppercase">{t.days.late}</div>
        </div>
        <div className="grid gap-x-px" style={{ gridTemplateColumns: `repeat(${byDay.length}, minmax(0, 1fr))` }}>
          {byDay.map((entries, g) => {
            const d = new Date(today.getTime() + g * 86_400_000);
            const weekend = ["Sat", "Sun"].includes(d.toLocaleDateString("en-US", { timeZone: TIME_ZONE, weekday: "short" }));
            return (
              <div key={g} className={cn("grid grid-rows-[1fr_auto] gap-1.5", weekend && "bg-zinc-50")}>
                <div className={cn("flex items-end justify-center border-b pb-1", g === 0 && "border-b-2 border-b-zinc-900")} style={height}>
                  <Stack entries={entries} />
                </div>
                <div className={cn("text-center font-mono text-[0.6rem] leading-tight text-muted-foreground tabular-nums", g === 0 && "font-semibold text-foreground")}>
                  <div>{g === 0 ? t.days.today : fmt(d, { weekday: "narrow" })}</div>
                  <div>{fmt(d, { day: "numeric" })}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SquareGroup>
  );
}

const AREA_COLORS = ["bg-zinc-800", "bg-sky-600", "bg-zinc-400", "bg-sky-300", "bg-zinc-600", "bg-teal-500"];
export const areaColor = (areas: string[], area: string) => (area === OUTSIDE_INDEX ? "bg-zinc-200" : AREA_COLORS[areas.filter((a) => a !== OUTSIDE_INDEX).indexOf(area) % AREA_COLORS.length]!);

/** Commits per day, stacked by area. */
export async function ActivityChart({ days, areas }: { days: ActivityDay[]; areas: string[] }) {
  const { t, locale } = await getText();
  const max = Math.max(1, ...days.map((g) => g.total));
  const fmt = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const areaName = (a: string) => (a === OUTSIDE_INDEX ? t.today.outsideIndex : a === OTHER_AREA ? t.today.otherArea : a);
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex h-28 items-end gap-[2px] border-b">
        {days.map((g) => (
          <div
            key={g.day}
            className="flex h-full min-w-0 flex-1 flex-col-reverse"
            title={`${fmt(g.day)}: ${t.today.commitsTitle(g.total)}${areas.filter((a) => g.byArea[a]).map((a) => `\n${areaName(a)} ${g.byArea[a]}`).join("")}`}
          >
            {areas.map((a) =>
              g.byArea[a] ? <span key={a} className={cn("w-full border-t border-card", areaColor(areas, a))} style={{ height: `${(g.byArea[a]! / max) * 100}%` }} /> : null,
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between font-mono text-[0.6rem] text-muted-foreground tabular-nums">
        <span>{fmt(days[0]!.day)}</span>
        <span>{fmt(days[Math.floor(days.length / 2)]!.day)}</span>
        <span>{t.days.today}</span>
      </div>
      {areas.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {areas.map((a) => (
            <span key={a} className={cn(label, "flex items-center gap-1.5")}>
              <span className={cn("size-2 rounded-[1px]", areaColor(areas, a))} aria-hidden />
              {areaName(a)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** One row per person: their open tasks, bar scaled to the most loaded person. */
export async function Load({ rows }: { rows: { person: string; count: Count }[] }) {
  const { t } = await getText();
  const name = (p: string) => (p === NO_OWNER ? t.today.noOwner : p);
  const max = Math.max(1, ...rows.map((r) => r.count.total));
  return (
    <ul className="grid grid-cols-1 gap-3">
      {rows.map((r) => (
        <li key={r.person} className="grid min-w-0 grid-cols-[minmax(0,7rem)_minmax(0,1fr)_2rem] items-center gap-3">
          <span className="truncate text-sm" title={name(r.person)}>{name(r.person)}</span>
          <SegmentBar count={r.count} scale={max} />
          <span className="text-right text-xs text-muted-foreground tabular-nums">{r.count.total}</span>
        </li>
      ))}
    </ul>
  );
}
