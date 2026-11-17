"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronsUpDown, LayoutGrid } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Le sezioni che esistono in ogni progetto: cambiando progetto si resta nella stessa. */
const SEZIONI_COMUNI = ["lavoro", "roadmap", "decisioni", "documenti", "grafo", "cerca", "indice"];

const nomeBreve = (nome: string) => nome.replace(/ \(.*\)$/, "");

/** In testa alla barra laterale: il progetto corrente, e il menu per passare a un altro o alla panoramica. */
export function SceltaProgetto({ ws, nome, repo, progetti }: { ws: string; nome: string; repo: string; progetti: { id: string; nome: string }[] }) {
  const percorso = usePathname();
  const sezione = percorso.split("/")[3];
  const dove = (id: string) => `/w/${id}${sezione && SEZIONI_COMUNI.includes(sezione) ? `/${sezione}` : ""}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-sidebar-accent">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm bg-foreground font-mono text-sm font-semibold text-background">P</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{nomeBreve(nome)}</span>
          <span className="block truncate font-mono text-[0.68rem] text-muted-foreground" title={repo}>{repo}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuItem render={<Link href="/" />}>
          <LayoutGrid />
          Tutti i progetti
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-mono text-[0.65rem] tracking-wider uppercase">Progetti</DropdownMenuLabel>
          {progetti.map((p) => (
            <DropdownMenuItem key={p.id} render={<Link href={dove(p.id)} />}>
              <span className="min-w-0 flex-1 truncate">{nomeBreve(p.nome)}</span>
              {p.id === ws && <Check className="text-muted-foreground" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
