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
import { useText } from "./lang";

/** The sections every project has: switching project keeps you in the same one. */
const COMMON_SECTIONS = ["work", "roadmap", "decisions", "documents", "graph", "search", "indexing"];

const shortName = (name: string) => name.replace(/ \(.*\)$/, "");

/** At the top of the sidebar: the current project, and the menu to switch to another one or to the overview. */
export function ProjectPicker({ ws, name, repo, projects }: { ws: string; name: string; repo: string; projects: { id: string; name: string }[] }) {
  const path = usePathname();
  const { t } = useText();
  const section = path.split("/")[3];
  const target = (id: string) => `/w/${id}${section && COMMON_SECTIONS.includes(section) ? `/${section}` : ""}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-sidebar-accent">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm bg-foreground font-mono text-sm font-semibold text-background">P</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{shortName(name)}</span>
          <span className="block truncate font-mono text-[0.68rem] text-muted-foreground" title={repo}>{repo}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuItem render={<Link href="/" />}>
          <LayoutGrid />
          {t.app.allProjects}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-mono text-[0.65rem] tracking-wider uppercase">{t.app.projects}</DropdownMenuLabel>
          {projects.map((p) => (
            <DropdownMenuItem key={p.id} render={<Link href={target(p.id)} />}>
              <span className="min-w-0 flex-1 truncate">{shortName(p.name)}</span>
              {p.id === ws && <Check className="text-muted-foreground" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
