import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PaginaSemplice } from "@/components/plancia/testata-semplice";
import { fonte } from "@/lib/dati";
import { richiediSessione } from "@/lib/supabase";

export const metadata = { title: "Workspace · Plancia" };

/** Scelta del workspace. Con uno solo si entra direttamente. */
export default async function SceltaWorkspace() {
  const { utente } = await richiediSessione();
  const lista = await (await fonte()).workspaces();
  if (lista.length === 1) redirect(`/w/${lista[0]!.id}`);

  return (
    <PaginaSemplice>
      <h1 className="text-2xl font-semibold tracking-tight">Workspace</h1>
      {lista.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Nessun workspace, per ora</CardTitle>
            <CardDescription>
              {utente.amministratore ? (
                <>
                  Crealo con lo script di amministrazione:{" "}
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">npm run admin -w @plancia/web -- crea-workspace &lt;nome&gt; &lt;owner/repo&gt;</code>
                  , poi <code className="rounded bg-muted px-1 py-0.5 text-xs">dai-accesso</code>.
                </>
              ) : (
                "Chiedi all'amministratore di darti accesso a un progetto."
              )}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {lista.map((w) => (
            <Link key={w.id} href={`/w/${w.id}`} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className="h-full transition-colors hover:bg-accent/50">
                <CardHeader>
                  <CardTitle>{w.nome}</CardTitle>
                  <CardDescription>{w.repo}@{w.branch}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PaginaSemplice>
  );
}
