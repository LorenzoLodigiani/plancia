import { richiediSessione } from "../../../lib/supabase";
import { ModuloPassword } from "./modulo";

export const metadata = { title: "Profilo · Plancia" };

export default async function Profilo() {
  const { utente } = await richiediSessione();
  return (
    <>
      <h1>Profilo</h1>
      <p>
        {utente.nome} · {utente.email}
        {utente.amministratore && <span className="etichetta">amministratore</span>}
      </p>
      <p className="tenue">Nome ed email sono anche l&apos;autore dei commit che farai dall&apos;interfaccia.</p>
      <h2>Password</h2>
      <ModuloPassword />
    </>
  );
}
