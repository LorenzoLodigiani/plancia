import { cn } from "@/lib/utils";
import { statoAperto, statoBloccato, statoChiuso, statoInCorso } from "@/lib/convenzioni";

/** Lo stato di un oggetto come pastiglia con un punto colorato. */
export function BadgeStato({ stato, className }: { stato: string | null; className?: string }) {
  if (!stato) return null;
  const tono = statoBloccato(stato)
    ? "text-rose-700 ring-rose-200"
    : statoInCorso(stato)
      ? "text-sky-700 ring-sky-200"
      : statoAperto(stato)
        ? "text-amber-700 ring-amber-200"
        : statoChiuso(stato)
          ? "text-emerald-700 ring-emerald-200"
          : "text-zinc-600 ring-zinc-200";
  return (
    <span className={cn("inline-flex h-5 items-center gap-1.5 rounded-sm bg-background px-1.5 font-mono text-[0.68rem] whitespace-nowrap ring-1 ring-inset", tono, className)}>
      <span className="size-1.5 rounded-[1px] bg-current" aria-hidden />
      {stato}
    </span>
  );
}

/** Un ID (T5, D12, 6.1) in carattere monospaziato. */
export function IdOggetto({ id, className }: { id: string | null; className?: string }) {
  if (!id) return null;
  return <span className={cn("rounded-sm border bg-background px-1.5 py-px font-mono text-[0.68rem] text-muted-foreground", className)}>{id}</span>;
}
