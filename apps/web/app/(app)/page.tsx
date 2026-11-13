import Link from "next/link";
import { redirect } from "next/navigation";
import { richiediSessione } from "../../lib/supabase";

export const metadata = { title: "Workspace · Plancia" };

/** Scelta del workspace. Con uno solo si entra direttamente. */
export default async function SceltaWorkspace() {
  const { db, utente } = await richiediSessione();
  const { data: lista, error } = await db.from("workspace").select("id, nome, repo, branch").order("nome");
  if (error) throw new Error(error.message);
  if (lista.length === 1) redirect(`/w/${lista[0]!.id}`);

  return (
    <>
      <h1>Workspace</h1>
      {lista.length === 0 ? (
        <p className="vuoto">
          Non hai ancora accesso a nessun workspace.
          {utente.amministratore
            ? " Crealo con lo script di amministrazione: npm run admin -w @plancia/web -- crea-workspace <nome> <owner/repo>, poi dai-accesso."
            : " Chiedi all'amministratore di dartelo."}
        </p>
      ) : (
        <ul className="elenco">
          {lista.map((w) => (
            <li key={w.id}>
              <Link href={`/w/${w.id}`}>{w.nome}</Link>
              <span className="tenue"> {w.repo}@{w.branch}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
