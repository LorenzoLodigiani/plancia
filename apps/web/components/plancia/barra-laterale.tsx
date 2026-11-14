"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck,
  Contact,
  FileText,
  KanbanSquare,
  Milestone,
  LogOut,
  Network,
  RefreshCcw,
  Scale,
  Search,
  UserRound,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

/** Voce attiva: fondo neutro e un filo nero a sinistra. */
const ATTIVA = "data-active:shadow-[inset_2px_0_0_var(--primary)] data-active:rounded-l-none";

const SEZIONI = [
  {
    etichetta: "Panoramica",
    voci: [
      { href: "", nome: "Oggi", icona: CalendarCheck },
      { href: "cerca", nome: "Cerca", icona: Search },
    ],
  },
  {
    etichetta: "Lavoro",
    voci: [
      { href: "lavoro", nome: "Lavoro", icona: KanbanSquare },
      { href: "roadmap", nome: "Roadmap", icona: Milestone },
      { href: "decisioni", nome: "Decisioni", icona: Scale },
    ],
  },
  {
    etichetta: "Conoscenza",
    voci: [
      { href: "documenti", nome: "Documenti", icona: FileText },
      { href: "grafo", nome: "Grafo", icona: Network },
    ],
  },
];

export function BarraLaterale({
  ws,
  nomeWorkspace,
  repo,
  utente,
  registri,
}: {
  ws: string;
  nomeWorkspace: string;
  repo: string;
  utente: string;
  /** Le viste `registro` dello schema (Persone, Aziende…): una voce ciascuna. */
  registri: { nome: string; slug: string }[];
}) {
  const percorso = usePathname();
  const base = `/w/${ws}`;
  const sezioni = registri.length
    ? [...SEZIONI.slice(0, 2), { etichetta: "Registri", voci: registri.map((r) => ({ href: `registri/${r.slug}`, nome: r.nome, icona: Contact })) }, ...SEZIONI.slice(2)]
    : SEZIONI;
  const attiva = (href: string) => (href === "" ? percorso === base : percorso === `${base}/${href}` || percorso.startsWith(`${base}/${href}/`));

  return (
    <Sidebar>
      <SidebarHeader className="px-4 pt-5 pb-3">
        <Link href={base} className="flex items-center gap-2.5">
          <span className="inline-flex size-7 items-center justify-center rounded-sm bg-foreground font-mono text-sm font-semibold text-background">P</span>
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold">Plancia</span>
            <span className="block truncate text-xs text-muted-foreground" title={repo}>{nomeWorkspace}</span>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-2">
        {sezioni.map((s) => (
          <SidebarGroup key={s.etichetta}>
            <SidebarGroupLabel className="font-mono text-[0.65rem] tracking-wider uppercase">{s.etichetta}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {s.voci.map((v) => (
                  <SidebarMenuButton key={v.nome} className={ATTIVA} isActive={attiva(v.href)} render={<Link href={v.href ? `${base}/${v.href}` : base} />}>
                    <v.icona />
                    <span>{v.nome}</span>
                  </SidebarMenuButton>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="px-4 pb-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className={ATTIVA} isActive={attiva("indice")} render={<Link href={`${base}/indice`} />}>
              <RefreshCcw />
              <span>Indice</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/profilo" />}>
              <UserRound />
              <span>{utente}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <form action="/esci" method="post">
              <SidebarMenuButton type="submit">
                <LogOut />
                <span>Esci</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
