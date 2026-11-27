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
import { ProjectPicker } from "./project-picker";

/** Active entry: neutral background and a black line on the left. */
const ACTIVE = "data-active:shadow-[inset_2px_0_0_var(--primary)] data-active:rounded-l-none";

const SECTIONS = [
  {
    label: "Overview",
    entries: [
      { href: "", name: "Today", icon: CalendarCheck },
      { href: "search", name: "Search", icon: Search },
    ],
  },
  {
    label: "Work",
    entries: [
      { href: "work", name: "Work", icon: KanbanSquare },
      { href: "roadmap", name: "Roadmap", icon: Milestone },
      { href: "decisions", name: "Decisions", icon: Scale },
    ],
  },
  {
    label: "Knowledge",
    entries: [
      { href: "documents", name: "Documents", icon: FileText },
      { href: "graph", name: "Graph", icon: Network },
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
  const base = `/w/${ws}`;
  const sections = registries.length
    ? [...SECTIONS.slice(0, 2), { label: "Registries", entries: registries.map((r) => ({ href: `registries/${r.slug}`, name: r.name, icon: Contact })) }, ...SECTIONS.slice(2)]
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
              <span>Index</span>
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
                <span>Sign out</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
