import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Titolo di una schermata, con descrizione e azioni a destra. */
export function Intestazione({ titolo, descrizione, azioni, sopra }: { titolo: ReactNode; descrizione?: ReactNode; azioni?: ReactNode; sopra?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {sopra && <div className="mb-2 font-mono text-[0.7rem] tracking-wider text-muted-foreground uppercase">{sopra}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{titolo}</h1>
        {descrizione && <p className="mt-1 text-sm text-muted-foreground">{descrizione}</p>}
      </div>
      {azioni && <div className="flex shrink-0 flex-wrap items-center gap-2">{azioni}</div>}
    </div>
  );
}

const TONI = {
  viola: "text-violet-600",
  blu: "text-sky-600",
  verde: "text-emerald-600",
  rosso: "text-rose-600",
  ambra: "text-amber-600",
  grigio: "text-zinc-500",
};

/** Una cifra in evidenza, con icona su riquadro colorato e una riga di contesto. */
export function Cifra({
  etichetta,
  valore,
  nota,
  icona: Icona,
  tono = "viola",
  evidenza = false,
}: {
  etichetta: string;
  valore: ReactNode;
  nota?: ReactNode;
  icona: LucideIcon;
  tono?: keyof typeof TONI;
  evidenza?: boolean;
}) {
  return (
    <Card className={cn("relative gap-0 py-0", evidenza && "ring-primary/30")}>
      {/* L'evidenza è un filo d'accento in alto, non una card piena. */}
      {evidenza && <span className="absolute inset-x-0 top-0 h-0.5 bg-primary" aria-hidden />}
      <CardContent className="grid gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase">{etichetta}</span>
          <span className={cn("shrink-0 [&_svg]:size-4", evidenza ? "text-primary" : TONI[tono])}>
            <Icona />
          </span>
        </div>
        <div className="min-w-0">
          <div className={cn("truncate text-2xl font-semibold tracking-tight tabular-nums", evidenza && "text-primary")}>{valore}</div>
          {nota && <div className="mt-0.5 truncate text-xs text-muted-foreground">{nota}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

/** Stato vuoto: una riga di spiegazione, mai una pagina bianca. */
export function Vuoto({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground", className)}>{children}</div>;
}
