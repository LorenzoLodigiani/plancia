import { ModuloAccesso } from "./modulo";

export const metadata = { title: "Accedi · Plancia" };

export default async function Accedi({ searchParams }: { searchParams: Promise<{ da?: string }> }) {
  const { da = "/" } = await searchParams;
  return (
    <main className="accesso">
      <h1>Plancia</h1>
      <p className="tenue">Gli account li crea l&apos;amministratore: non c&apos;è registrazione.</p>
      <ModuloAccesso da={da} />
    </main>
  );
}
