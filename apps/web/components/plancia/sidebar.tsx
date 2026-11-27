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
import type { Dict } from "@/lib/i18n";
import { LangSwitch, useText } from "./lang";
import { ProjectPicker } from "./project-picker";

/** Active entry: neutral background and a black line on the left. */
const ACTIVE = "data-active:shadow-[inset_2px_0_0_var(--primary)] data-active:rounded-l-none";

const sectionsOf = ({ sections: s, pages: p }: Dict["app"]) => [
  {
    label: s.overview,
    entries: [
      { href: "", name: p.today, icon: CalendarCheck },
      { href: "search", name: p.search, icon: Search },
    ],
  },
  {
    label: s.work,
    entries: [
      { href: "work", name: p.work, icon: KanbanSquare },
      { href: "roadmap", name: p.roadmap, icon: Milestone },
      { href: "decisions", name: p.decisions, icon: Scale },
    ],
  },
  {
    label: s.knowledge,
    entries: [
      { href: "documents", name: p.documents, icon: FileText },
      { href: "graph", name: p.graph, icon: Network },
    ],
  },
];

export function AppSidebar({
  ws,
  workspaceName,
  repo,
  user,
  registries,
  projects,
}: {
  ws: string;
  workspaceName: string;
  repo: string;
  user: string;
  /** The schema's `registry` views (People, Companies…): one entry each. */
  registries: { name: string; slug: string }[];
  /** Every project the user has access to, for the menu at the top. */
  projects: { id: string; name: string }[];
}) {
  const path = usePathname();
  const { t } = useText();
  const base = `/w/${ws}`;
  const SECTIONS = sectionsOf(t.app);
  const sections = registries.length
    ? [...SECTIONS.slice(0, 2), { label: t.app.sections.registries, entries: registries.map((r) => ({ href: `registries/${r.slug}`, name: r.name, icon: Contact })) }, ...SECTIONS.slice(2)]
    : SECTIONS;
  const active = (href: string) => (href === "" ? path === base : path === `${base}/${href}` || path.startsWith(`${base}/${href}/`));

  return (
    <Sidebar>
      <SidebarHeader className="px-4 pt-5 pb-3">
        <ProjectPicker ws={ws} name={workspaceName} repo={repo} projects={projects} />
      </SidebarHeader>
      <SidebarContent className="px-2">
        {sections.map((s) => (
          <SidebarGroup key={s.label}>
            <SidebarGroupLabel className="font-mono text-[0.65rem] tracking-wider uppercase">{s.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {s.entries.map((v) => (
                  <SidebarMenuButton key={v.name} className={ACTIVE} isActive={active(v.href)} render={<Link href={v.href ? `${base}/${v.href}` : base} />}>
                    <v.icon />
                    <span>{v.name}</span>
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
            <SidebarMenuButton className={ACTIVE} isActive={active("indexing")} render={<Link href={`${base}/indexing`} />}>
              <RefreshCcw />
              <span>{t.app.index}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/profile" />}>
              <UserRound />
              <span>{user}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <form action="/sign-out" method="post">
              <SidebarMenuButton type="submit">
                <LogOut />
                <span>{t.app.signOut}</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
          <SidebarMenuItem className="px-2 pt-1">
            <LangSwitch />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
