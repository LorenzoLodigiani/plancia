import { cn } from "@/lib/utils";
import { statoAperto, statoBloccato, statoChiuso, statoInCorso } from "@/lib/convenzioni";

/** Lo stato di un oggetto come pastiglia con un punto colorato. */
export function BadgeStato({ stato, className }: { stato: string | null; className?: string }) {
  if (!stato) return null;
  const tono = statoBloccato(stato)
    ? "bg-rose-50 text-rose-700 ring-rose-200"
    : statoInCorso(stato)
      ? "bg-sky-50 text-sky-700 ring-sky-200"
      : statoAperto(stato)
        ? "bg-amber-50 text-amber-800 ring-amber-200"
        : statoChiuso(stato)
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-zinc-50 text-zinc-600 ring-zinc-200";
  return (
    <span className={cn("inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap ring-1 ring-inset", tono, className)}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {stato}
    </span>
  );
}

/** Un ID (T5, D12, 6.1) in carattere monospaziato. */
export function IdOggetto({ id, className }: { id: string | null; className?: string }) {
  if (!id) return null;
  return <span className={cn("rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.7rem] font-medium text-muted-foreground", className)}>{id}</span>;
}
