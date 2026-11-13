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

// Tinte chiare per il riquadro e scure per l'icona: leggibili e coerenti con l'accento viola.
const COLORI = {
  viola: "bg-violet-100 text-violet-700",
  blu: "bg-sky-100 text-sky-700",
  verde: "bg-emerald-100 text-emerald-700",
  rosso: "bg-rose-100 text-rose-700",
  ambra: "bg-amber-100 text-amber-700",
  grigio: "bg-zinc-100 text-zinc-600",
  indaco: "bg-indigo-100 text-indigo-700",
  rosa: "bg-fuchsia-100 text-fuchsia-700",
  ciano: "bg-cyan-100 text-cyan-700",
  ardesia: "bg-slate-200 text-slate-700",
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
        "inline-flex shrink-0 items-center justify-center rounded-lg",
        COLORI[coloreTipo(tipo)],
        dimensione === "sm" && "size-6 [&_svg]:size-3.5",
        dimensione === "md" && "size-8 [&_svg]:size-4",
        dimensione === "lg" && "size-10 rounded-xl [&_svg]:size-5",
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
