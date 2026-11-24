import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** The title of a screen, with description and actions on the right. */
export function PageHeader({ title, description, actions, above }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; above?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {above && <div className="mb-2 font-mono text-[0.7rem] tracking-wider text-muted-foreground uppercase">{above}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  blue: "text-sky-600",
  green: "text-emerald-600",
  red: "text-rose-600",
  amber: "text-amber-600",
  grey: "text-zinc-500",
};

/** A highlighted figure, with an icon and a line of context. */
export function Figure({
  label,
  value,
  note,
  icon: Icon,
  tone = "grey",
  highlight = false,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  highlight?: boolean;
}) {
  return (
    <Card className={cn("relative gap-0 py-0", highlight && "ring-primary/30")}>
      {/* The highlight is a thin accent line at the top, not a filled card. */}
      {highlight && <span className="absolute inset-x-0 top-0 h-0.5 bg-primary" aria-hidden />}
      <CardContent className="grid gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase">{label}</span>
          <span className={cn("shrink-0 [&_svg]:size-4", highlight ? "text-primary" : TONES[tone])}>
            <Icon />
          </span>
        </div>
        <div className="min-w-0">
          <div className={cn("truncate text-2xl font-semibold tracking-tight tabular-nums", highlight && "text-primary")}>{value}</div>
          {note && <div className="mt-0.5 truncate text-xs text-muted-foreground">{note}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

/** Empty state: one line of explanation, never a blank page. */
export function Empty({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground", className)}>{children}</div>;
}
