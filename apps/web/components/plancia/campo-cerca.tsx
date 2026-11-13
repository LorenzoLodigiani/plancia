import { Search } from "lucide-react";

/** Il campo di ricerca della testata: un modulo GET verso la pagina Cerca, senza JavaScript. */
export function CampoCerca({ ws, valore }: { ws: string; valore?: string }) {
  return (
    <form action={`/w/${ws}/cerca`} className="relative w-full max-w-md" role="search">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        name="q"
        defaultValue={valore}
        placeholder="Cerca documenti, task, decisioni, ID…"
        aria-label="Cerca"
        className="h-9 w-full rounded-md border bg-card pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
      />
    </form>
  );
}
