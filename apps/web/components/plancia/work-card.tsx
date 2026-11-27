import Link from "next/link";
import type { Item } from "@plancia/core";
import { CalendarClock, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { dueOf } from "@/lib/conventions";
import { getText } from "@/lib/lang";
import { hrefItem } from "@/lib/paths";
import { daysTo, parseDueDate, people } from "@/lib/view";
import { dueTone, initials, plainTitle, when } from "@/lib/work";
import { ItemId } from "./status";
import { TypeIcon } from "./type-icon";

const DUE_TONE = {
  overdue: "bg-rose-50 text-rose-700 ring-rose-200",
  soon: "bg-amber-50 text-amber-800 ring-amber-200",
  normal: "bg-zinc-50 text-zinc-600 ring-zinc-200",
};

/** Small avatars with the initials of the people in an owner field. */
export function Avatars({ owner }: { owner: unknown }) {
  const list = people(owner);
  if (list.length === 0) return null;
  return (
    <span className="flex shrink-0 -space-x-1.5" title={list.join(", ")}>
      {list.slice(0, 3).map((p) => (
        <span key={p} className="inline-flex size-7 items-center justify-center rounded-sm border bg-background font-mono text-[0.6rem] text-foreground">
          {initials(p)}
        </span>
      ))}
      {list.length > 3 && (
        <span className="inline-flex size-7 items-center justify-center rounded-sm border bg-muted font-mono text-[0.6rem] text-muted-foreground">+{list.length - 3}</span>
      )}
    </span>
  );
}

/** The due date as a pill: red if past, amber within a week. */
export async function Due({ due, today }: { due: unknown; today: Date }) {
  if (typeof due !== "string" || !due.trim()) return null;
  const date = parseDueDate(due);
  if (!date) {
    return (
      <span className="inline-flex max-w-full items-center gap-1 truncate text-xs text-muted-foreground" title={due}>
        <CalendarClock className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{due}</span>
      </span>
    );
  }
  const { lang, locale } = await getText();
  const g = daysTo(date, today);
  const label = date.toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded-sm px-1.5 font-mono text-[0.68rem] whitespace-nowrap ring-1 ring-inset", DUE_TONE[dueTone(g)])} title={`${due} · ${when(g, lang)}`}>
      <CalendarClock className="size-3" aria-hidden />
      {label}
    </span>
  );
}

/** A kanban card: compact, clickable, with the information needed to decide. */
export function WorkCard({ ws, item, today, showType }: { ws: string; item: Item; today: Date; showType: boolean }) {
  const file = item.path.split("/").pop();
  const due = dueOf(item);
  return (
    <Link
      href={hrefItem(ws, item.key)}
      className="group grid min-w-0 grid-cols-1 gap-2 rounded-md bg-card p-3 text-sm ring-1 ring-foreground/10 transition hover:ring-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex items-center gap-2">
        {showType && <TypeIcon type={item.type} size="sm" />}
        <ItemId id={item.id} />
      </div>
      <p className="line-clamp-3 leading-snug font-medium text-foreground group-hover:text-accent-foreground">{plainTitle(item.title)}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 empty:hidden">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Due due={due} today={today} />
          {!item.fields["owner"] && !due && (
            <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <FileText className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{file}</span>
            </span>
          )}
        </div>
        <Avatars owner={item.fields["owner"]} />
      </div>
    </Link>
  );
}
