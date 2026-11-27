import { cn } from "@/lib/utils";
import { kindOf, type StatusKind } from "@/lib/conventions";

/**
 * An item's status as a badge with a coloured dot, in the same colours as Today's squares.
 * `kind` is what the indexer decided the status means (it knows the project's own words); without it, the name decides.
 */
export function StatusBadge({ status, kind, className }: { status: string | null; kind?: StatusKind | null; className?: string }) {
  if (!status) return null;
  const k = kindOf({ status, kind });
  // Green done, yellow in progress or open, red blocked, grey to do.
  const tone = k === "blocked"
    ? "text-rose-700 ring-rose-200 [&>span]:bg-rose-500"
    : k === "inProgress" || k === "open"
      ? "text-amber-800 ring-amber-200 [&>span]:bg-amber-400"
      : k === "done"
        ? "text-emerald-700 ring-emerald-200 [&>span]:bg-emerald-500"
        : "text-zinc-600 ring-zinc-200 [&>span]:bg-zinc-300";
  return (
    <span className={cn("inline-flex h-5 items-center gap-1.5 rounded-sm bg-background px-1.5 font-mono text-[0.68rem] whitespace-nowrap ring-1 ring-inset", tone, className)}>
      <span className="size-1.5 rounded-[1px]" aria-hidden />
      {status}
    </span>
  );
}

/** An ID (T5, D12, 6.1) in monospace. */
export function ItemId({ id, className }: { id: string | null; className?: string }) {
  if (!id) return null;
  return <span className={cn("rounded-sm border bg-background px-1.5 py-px font-mono text-[0.68rem] text-muted-foreground", className)}>{id}</span>;
}
