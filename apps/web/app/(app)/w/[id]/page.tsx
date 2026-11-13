import { notFound } from "next/navigation";
import { richiediSessione } from "../../../../lib/supabase";

interface Diagnosi {
  livello: string;
  codice: string;
  messaggio: string;
  percorso?: string;
  riga?: number;
}

/** Stato del workspace: l'ultima indicizzazione e cosa c'è nell'indice. Le schermate vere arrivano dopo. */
export default async function Workspace({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await richiediSessione();

  const { data: ws } = await db.from("workspace").select("nome, repo, branch").eq("id", id).maybeSingle();
  if (!ws) notFound();

  const [{ data: ultima }, { data: oggetti }, { count: documenti }] = await Promise.all([
    db.from("indicizzazione").select("ricevuta_il, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica").eq("workspace_id", id).order("ricevuta_il", { ascending: false }).limit(1).maybeSingle(),
    db.from("oggetto").select("tipo, stato").eq("workspace_id", id),
    db.from("documento").select("chiave", { count: "exact", head: true }).eq("workspace_id", id),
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
      <h1>{ws.nome}</h1>
      <p className="tenue">{ws.repo}@{ws.branch}</p>

      <section>
        <h2>Ultima indicizzazione</h2>
        {ultima ? (
          <p>
            {new Date(ultima.ricevuta_il).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" })}
            {ultima.commit_sha && <> · commit <code>{ultima.commit_sha.slice(0, 7)}</code></>}
            {ultima.durata_ms !== null && <> · {ultima.durata_ms} ms</>}
            <br />
            {documenti ?? ultima.documenti} documenti · {ultima.oggetti} oggetti · {ultima.legami} legami
          </p>
        ) : (
          <p className="vuoto">Mai indicizzato. Serve un push sul repo con il workflow di Plancia, oppure &quot;Run workflow&quot; su GitHub.</p>
        )}
      </section>

      {perTipo.size > 0 && (
        <section>
          <h2>Oggetti</h2>
          <table className="tabella">
            <thead>
              <tr><th>Tipo</th><th>Quanti</th><th>Per stato</th></tr>
            </thead>
            <tbody>
              {[...perTipo].map(([tipo, stati]) => (
                <tr key={tipo}>
                  <td>{tipo}</td>
                  <td className="numero">{[...stati.values()].reduce((a, b) => a + b, 0)}</td>
                  <td>{[...stati].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {diagnostica.length > 0 && (
        <section>
          <h2>Da sistemare nel repo ({diagnostica.length})</h2>
          <ul className="elenco">
            {diagnostica.slice(0, 30).map((d, i) => (
              <li key={i}>
                <span className="etichetta">{d.codice}</span> {d.messaggio}
                {d.percorso && <span className="tenue"> · {d.percorso}{d.riga ? `:${d.riga}` : ""}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
