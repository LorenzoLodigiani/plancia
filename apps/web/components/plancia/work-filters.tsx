import Link from "next/link";
import { cn } from "@/lib/utils";

/** A row of filters as chip links: the active filter is filled, the others outlined. No JavaScript. */
export function FilterRow({
  label,
  options,
}: {
  label: string;
  options: { name: string; href: string; active: boolean; count?: number }[];
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-14 shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
      <div className="-my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1 [scrollbar-width:none]">
        {options.map((o) => (
          <Link
            key={o.name}
            href={o.href}
            scroll={false}
            aria-current={o.active ? "true" : undefined}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset transition",
              o.active ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground ring-border hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {o.name}
            {o.count !== undefined && <span className={cn("tabular-nums", o.active ? "text-white/75" : "text-muted-foreground")}>{o.count}</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}
