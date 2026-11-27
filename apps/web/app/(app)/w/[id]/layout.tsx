import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/plancia/sidebar";
import { SearchField } from "@/components/plancia/search-field";
import { dataSource, latestOf } from "@/lib/data";
import { registriesOf } from "@/lib/registry";
import { requireSession } from "@/lib/supabase";
import { recordVisit } from "@/lib/visits";

export default async function WorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession();
  const src = await dataSource();
  const [ws, latest, projects] = await Promise.all([src.workspace(id), latestOf(id), src.workspaces()]);
  if (!ws) notFound();
  // Once per entry into the workspace: the layout stays while you move between its pages.
  recordVisit(user.id, id);
  const registries = registriesOf(latest?.views ?? []).map((r) => ({ name: r.view.name, slug: r.slug }));

  return (
    <SidebarProvider>
      <AppSidebar ws={id} workspaceName={ws.name} repo={`${ws.repo}@${ws.branch}`} user={user.name} registries={registries} projects={projects.map((p) => ({ id: p.id, name: p.name }))} />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur md:px-8">
          <SidebarTrigger className="md:hidden" />
          <SearchField ws={id} />
        </header>
        {/* grid-cols-1 = minmax(0, 1fr): the column follows the screen, not the longest text. */}
        <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-6 px-4 py-6 md:px-8 md:py-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
