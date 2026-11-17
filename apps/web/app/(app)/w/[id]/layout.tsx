import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { BarraLaterale } from "@/components/plancia/barra-laterale";
import { CampoCerca } from "@/components/plancia/campo-cerca";
import { fonte, ultimaDi } from "@/lib/dati";
import { registriDi } from "@/lib/registro";
import { richiediSessione } from "@/lib/supabase";

export default async function LayoutWorkspace({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { utente } = await richiediSessione();
  const f = await fonte();
  const [ws, ultima, progetti] = await Promise.all([f.workspace(id), ultimaDi(id), f.workspaces()]);
  if (!ws) notFound();
  const registri = registriDi(ultima?.viste ?? []).map((r) => ({ nome: r.vista.nome, slug: r.slug }));

  return (
    <SidebarProvider>
      <BarraLaterale ws={id} nomeWorkspace={ws.nome} repo={`${ws.repo}@${ws.branch}`} utente={utente.nome} registri={registri} progetti={progetti.map((p) => ({ id: p.id, nome: p.nome }))} />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur md:px-8">
          <SidebarTrigger className="md:hidden" />
          <CampoCerca ws={id} />
        </header>
        {/* grid-cols-1 = minmax(0, 1fr): la colonna segue lo schermo, non il testo più lungo. */}
        <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-6 px-4 py-6 md:px-8 md:py-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
