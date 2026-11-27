import Link from "next/link";
import type { Item } from "@plancia/core";
import { ArrowRight, Quote } from "lucide-react";
import { cn } from "@/lib/utils";
import { field } from "@/lib/conventions";
import { hrefItem } from "@/lib/paths";
import { plainTitle, readableDate, withoutIdPrefix } from "@/lib/work";
import { ItemId } from "./status";

const dateOf = (o: Item) => readableDate(field(o.fields, "date", "data"));

/** A decision in a list: ID, title, date, how many sources cite it, and supersessions. */
export function DecisionRow({
  ws,
  decision,
  citations,
  supersededBy,
  supersedes,
}: {
  ws: string;
  decision: Item;
  citations: number;
  supersededBy?: Item;
  supersedes?: Item[];
}) {
  const date = dateOf(decision);
  return (
    <li>
      <Link
        href={hrefItem(ws, decision.key)}
        className={cn(
          "group grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-lg px-3 py-3 transition hover:bg-accent/50 sm:grid-cols-[3.5rem_1fr_auto] sm:items-center",
          supersededBy && "opacity-60 hover:opacity-100",
        )}
      >
        <span className="pt-0.5 sm:pt-0">{decision.id ? <ItemId id={decision.id} /> : <span className="inline-block w-8 text-center text-xs text-muted-foreground">—</span>}</span>
        <span className="min-w-0">
          <span className={cn("line-clamp-2 text-sm leading-snug font-medium group-hover:text-accent-foreground", supersededBy && "line-through decoration-muted-foreground/50")}>
            {withoutIdPrefix(plainTitle(decision.title), decision.id)}
          </span>
          {(supersededBy || (supersedes && supersedes.length > 0)) && (
            <span className="mt-1 flex flex-wrap gap-1.5 text-xs">
              {supersededBy && (
                <span className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-px font-mono text-[0.68rem] text-muted-foreground">
                  superseded by <ArrowRight className="size-3" aria-hidden /> {supersededBy.id ?? "a more recent decision"}
                  {dateOf(supersededBy) ? ` · ${dateOf(supersededBy)}` : ""}
                </span>
              )}
              {supersedes?.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1 rounded-sm border border-primary/30 px-1.5 py-px font-mono text-[0.68rem] text-primary">
                  supersedes {s.id ?? plainTitle(s.title).slice(0, 30)}
                  {dateOf(s) ? ` of ${dateOf(s)}` : ""}
                </span>
              ))}
            </span>
          )}
        </span>
        <span className="col-start-2 flex items-center gap-3 text-xs text-muted-foreground sm:col-start-3 sm:justify-end">
          {date && <span className="whitespace-nowrap">{date}</span>}
          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap tabular-nums", citations === 0 && "opacity-50")} title="Sources that cite it">
            <Quote className="size-3" aria-hidden />
            {citations}
          </span>
        </span>
      </Link>
    </li>
  );
}
