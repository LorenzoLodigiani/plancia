import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Titolo di una schermata, con descrizione e azioni a destra. */
export function Intestazione({ titolo, descrizione, azioni, sopra }: { titolo: ReactNode; descrizione?: ReactNode; azioni?: ReactNode; sopra?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {sopra && <div className="mb-1 text-sm text-muted-foreground">{sopra}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{titolo}</h1>
        {descrizione && <p className="mt-1 text-sm text-muted-foreground">{descrizione}</p>}
      </div>
      {azioni && <div className="flex shrink-0 flex-wrap items-center gap-2">{azioni}</div>}
    </div>
  );
}

const TONI = {
  viola: "bg-violet-100 text-violet-700",
  blu: "bg-sky-100 text-sky-700",
  verde: "bg-emerald-100 text-emerald-700",
  rosso: "bg-rose-100 text-rose-700",
  ambra: "bg-amber-100 text-amber-700",
  grigio: "bg-zinc-100 text-zinc-600",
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
    <Card className={cn("gap-0 py-0", evidenza && "border-transparent bg-primary text-primary-foreground")}>
      <CardContent className="flex items-start gap-3 p-4">
        <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4.5", evidenza ? "bg-white/15 text-white" : TONI[tono])}>
          <Icona />
        </span>
        <div className="min-w-0">
          <div className={cn("text-xs font-medium", evidenza ? "text-white/80" : "text-muted-foreground")}>{etichetta}</div>
          <div className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{valore}</div>
          {nota && <div className={cn("mt-0.5 text-xs", evidenza ? "text-white/75" : "text-muted-foreground")}>{nota}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

/** Stato vuoto: una riga di spiegazione, mai una pagina bianca. */
export function Vuoto({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-dashed bg-card/50 px-4 py-8 text-center text-sm text-muted-foreground", className)}>{children}</div>;
}
