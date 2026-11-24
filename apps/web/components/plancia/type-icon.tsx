import {
  Building2,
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
import type { Labels } from "@/lib/data";
import { cn } from "@/lib/utils";

/**
 * Icon and colour of every type. Known types have their own; the others take a colour from their name,
 * always the same, so a new type of the schema is recognisable without touching the code.
 * Italian type names (older schemas) map to the same icons.
 */

const ICONS: Record<string, LucideIcon> = {
  task: ListTodo,
  decision: Scale,
  blocker: OctagonAlert,
  "product-step": Flag,
  phase: Flag,
  person: User,
  contact: User,
  company: Building2,
  customer: Building2,
  goal: Target,
  kpi: Target,
  document: FileText,
  log: NotebookPen,
  id: CircleDashed,
  decisione: Scale,
  bloccante: OctagonAlert,
  "fase-prodotto": Flag,
  fase: Flag,
  persona: User,
  contatto: User,
  azienda: Building2,
  cliente: Building2,
  obiettivo: Target,
};

// Neutral square with a thin border; the type's colour is only in the icon's stroke.
const COLORS = {
  blue: "text-sky-600",
  green: "text-emerald-600",
  red: "text-rose-600",
  amber: "text-amber-600",
  grey: "text-zinc-500",
  cyan: "text-cyan-600",
  slate: "text-slate-700",
} as const;
type Color = keyof typeof COLORS;

const TYPE_COLOR: Record<string, Color> = {
  task: "blue",
  decision: "cyan",
  blocker: "red",
  "product-step": "green",
  phase: "green",
  person: "amber",
  contact: "amber",
  company: "slate",
  customer: "slate",
  document: "grey",
  log: "slate",
  id: "grey",
  decisione: "cyan",
  bloccante: "red",
  "fase-prodotto": "green",
  fase: "green",
  persona: "amber",
  contatto: "amber",
  azienda: "slate",
  cliente: "slate",
};
const ROTATION: Color[] = ["cyan", "amber", "green", "blue", "slate"];

export function typeColor(type: string): Color {
  if (TYPE_COLOR[type]) return TYPE_COLOR[type];
  let h = 0;
  for (const c of type) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ROTATION[h % ROTATION.length]!;
}

/** Hex colour of the type, for the graph (canvas). */
export function typeHex(type: string): string {
  return {
    blue: "#0284c7",
    green: "#059669",
    red: "#e11d48",
    amber: "#d97706",
    grey: "#71717a",
    cyan: "#0891b2",
    slate: "#334155",
  }[typeColor(type)];
}

export function TypeIcon({ type, className, size = "md" }: { type: string; className?: string; size?: "sm" | "md" | "lg" }) {
  const Icon = ICONS[type] ?? Circle;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-sm border bg-background",
        COLORS[typeColor(type)],
        size === "sm" && "size-6 [&_svg]:size-3.5",
        size === "md" && "size-8 [&_svg]:size-4",
        size === "lg" && "size-10 rounded-md [&_svg]:size-5",
        className,
      )}
      aria-hidden
    >
      <Icon />
    </span>
  );
}

/** The name of a type on screen: the schema's label if any, otherwise "product-step" → "Product step". */
export function typeName(type: string, plural = false, labels?: Labels): string {
  const e = labels?.[type];
  if (e) return plural ? e.plural : e.singular;
  const special: Record<string, [string, string]> = {
    task: ["Task", "Tasks"],
    decision: ["Decision", "Decisions"],
    blocker: ["Blocker", "Blockers"],
    person: ["Person", "People"],
    document: ["Document", "Documents"],
    log: ["Log", "Logs"],
    id: ["Unresolved ID", "Unresolved IDs"],
  };
  if (special[type]) return special[type][plural ? 1 : 0];
  const s = type.replace(/[-_]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
