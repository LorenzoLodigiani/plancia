import {
  Circle,
  CircleDashed,
  FileText,
  Flag,
  type LucideIcon,
  ListTodo,
  NotebookPen,
  OctagonAlert,
  Scale,
  Target,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Icona e colore di ogni tipo. I tipi noti hanno i loro; gli altri prendono un colore dal nome,
 * sempre lo stesso, così un tipo nuovo dello schema è riconoscibile senza toccare il codice.
 */

const ICONE: Record<string, LucideIcon> = {
  task: ListTodo,
  decisione: Scale,
  bloccante: OctagonAlert,
  "fase-prodotto": Flag,
  fase: Flag,
  persona: User,
  obiettivo: Target,
  kpi: Target,
  documento: FileText,
  log: NotebookPen,
  id: CircleDashed,
};

// Riquadro neutro con un filo di bordo; il colore del tipo sta solo nel tratto dell'icona.
const COLORI = {
  viola: "text-violet-600",
  blu: "text-sky-600",
  verde: "text-emerald-600",
  rosso: "text-rose-600",
  ambra: "text-amber-600",
  grigio: "text-zinc-500",
  indaco: "text-indigo-600",
  rosa: "text-fuchsia-600",
  ciano: "text-cyan-600",
  ardesia: "text-slate-700",
} as const;
type Colore = keyof typeof COLORI;

const COLORE_TIPO: Record<string, Colore> = {
  task: "blu",
  decisione: "viola",
  bloccante: "rosso",
  "fase-prodotto": "verde",
  fase: "verde",
  persona: "ambra",
  documento: "grigio",
  log: "ardesia",
  id: "grigio",
};
const GIRO: Colore[] = ["indaco", "rosa", "ciano", "ambra", "verde", "blu"];

export function coloreTipo(tipo: string): Colore {
  if (COLORE_TIPO[tipo]) return COLORE_TIPO[tipo];
  let h = 0;
  for (const c of tipo) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return GIRO[h % GIRO.length]!;
}

/** Colore esadecimale del tipo, per il grafo (canvas). */
export function esadecimaleTipo(tipo: string): string {
  return {
    viola: "#7c3aed",
    blu: "#0284c7",
    verde: "#059669",
    rosso: "#e11d48",
    ambra: "#d97706",
    grigio: "#71717a",
    indaco: "#4f46e5",
    rosa: "#c026d3",
    ciano: "#0891b2",
    ardesia: "#334155",
  }[coloreTipo(tipo)];
}

export function IconaTipo({ tipo, className, dimensione = "md" }: { tipo: string; className?: string; dimensione?: "sm" | "md" | "lg" }) {
  const Icona = ICONE[tipo] ?? Circle;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-sm border bg-background",
        COLORI[coloreTipo(tipo)],
        dimensione === "sm" && "size-6 [&_svg]:size-3.5",
        dimensione === "md" && "size-8 [&_svg]:size-4",
        dimensione === "lg" && "size-10 rounded-md [&_svg]:size-5",
        className,
      )}
      aria-hidden
    >
      <Icona />
    </span>
  );
}

/** "fase-prodotto" → "Fase prodotto". */
export function nomeTipo(tipo: string, plurale = false): string {
  const speciali: Record<string, [string, string]> = {
    task: ["Task", "Task"],
    decisione: ["Decisione", "Decisioni"],
    bloccante: ["Bloccante", "Bloccanti"],
    persona: ["Persona", "Persone"],
    documento: ["Documento", "Documenti"],
    log: ["Log", "Log"],
    id: ["ID non risolto", "ID non risolti"],
  };
  if (speciali[tipo]) return speciali[tipo][plurale ? 1 : 0];
  const s = tipo.replace(/[-_]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
