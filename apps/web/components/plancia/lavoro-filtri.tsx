import Link from "next/link";
import { cn } from "@/lib/utils";

/** Una riga di filtri come chip-link: il filtro attivo è pieno, gli altri contornati. Niente JavaScript. */
export function Filtri({
  etichetta,
  opzioni,
}: {
  etichetta: string;
  opzioni: { nome: string; href: string; attivo: boolean; conta?: number }[];
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-14 shrink-0 text-xs font-medium text-muted-foreground">{etichetta}</span>
      <div className="-my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1 [scrollbar-width:none]">
        {opzioni.map((o) => (
          <Link
            key={o.nome}
            href={o.href}
            scroll={false}
            aria-current={o.attivo ? "true" : undefined}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap ring-1 ring-inset transition",
              o.attivo ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {o.nome}
            {o.conta !== undefined && <span className={cn("tabular-nums", o.attivo ? "text-white/75" : "text-muted-foreground")}>{o.conta}</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}
