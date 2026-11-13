import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { richiediSessione } from "@/lib/supabase";

interface Diagnosi {
  livello: string;
  codice: string;
  messaggio: string;
  percorso?: string;
  riga?: number;
}

const numero = (n: number) => n.toLocaleString("it-IT");

/** Stato del workspace: l'ultima indicizzazione e cosa c'è nell'indice. Le schermate vere arrivano dopo. */
export default async function Workspace({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await richiediSessione();

  const { data: ws } = await db.from("workspace").select("nome, repo, branch").eq("id", id).maybeSingle();
  if (!ws) notFound();

  const [{ data: ultima }, { data: oggetti }] = await Promise.all([
    db.from("indicizzazione").select("ricevuta_il, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica").eq("workspace_id", id).order("ricevuta_il", { ascending: false }).limit(1).maybeSingle(),
    db.from("oggetto").select("tipo, stato").eq("workspace_id", id),
  ]);

  const perTipo = new Map<string, Map<string, number>>();
  for (const o of oggetti ?? []) {
    const stati = perTipo.get(o.tipo) ?? new Map<string, number>();
    stati.set(o.stato ?? "—", (stati.get(o.stato ?? "—") ?? 0) + 1);
    perTipo.set(o.tipo, stati);
  }
  const diagnostica = ((ultima?.diagnostica ?? []) as Diagnosi[]).filter((d) => d.livello !== "info");

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{ws.nome}</h1>
        <p className="text-sm text-muted-foreground">{ws.repo}@{ws.branch}</p>
      </div>

      {ultima ? (
        <div className="grid grid-cols-3 gap-4">
          {[
            ["Documenti", ultima.documenti],
            ["Oggetti", ultima.oggetti],
            ["Legami", ultima.legami],
          ].map(([etichetta, valore]) => (
            <Card key={etichetta as string} size="sm">
              <CardHeader>
                <CardDescription>{etichetta}</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{numero(valore as number)}</CardTitle>
              </CardHeader>
            </Card>
          ))}
          <p className="col-span-3 -mt-2 text-sm text-muted-foreground">
            Indicizzato il {new Date(ultima.ricevuta_il).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" })}
            {ultima.commit_sha && <> · commit <code className="font-mono text-xs">{ultima.commit_sha.slice(0, 7)}</code></>}
            {ultima.durata_ms !== null && <> · {numero(ultima.durata_ms)} ms</>}
          </p>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Mai indicizzato</CardTitle>
            <CardDescription>Serve un push sul repo con il workflow di Plancia, oppure &quot;Run workflow&quot; su GitHub.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {perTipo.size > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Oggetti</CardTitle>
            <CardDescription>Per tipo e stato, come li legge lo schema del progetto.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Quanti</TableHead>
                  <TableHead className="hidden sm:table-cell">Per stato</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...perTipo].map(([tipo, stati]) => (
                  <TableRow key={tipo}>
                    <TableCell className="font-medium">{tipo}</TableCell>
                    <TableCell className="text-right tabular-nums">{numero([...stati.values()].reduce((a, b) => a + b, 0))}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {[...stati].sort((a, b) => b[1] - a[1]).map(([s, n]) => (
                          <Badge key={s} variant="secondary">{s} {n}</Badge>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {diagnostica.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Da sistemare nel repo</CardTitle>
            <CardDescription>{diagnostica.length} avvisi dall&apos;ultima indicizzazione.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {diagnostica.slice(0, 30).map((d, i) => (
                <li key={i} className="grid gap-1 text-sm sm:flex sm:items-baseline sm:gap-2">
                  <Badge variant="outline" className="w-fit shrink-0">{d.codice}</Badge>
                  <span>
                    {d.messaggio}
                    {d.percorso && <span className="text-muted-foreground"> · {d.percorso}{d.riga ? `:${d.riga}` : ""}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
