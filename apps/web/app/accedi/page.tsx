import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModuloAccesso } from "./modulo";

export const metadata = { title: "Accedi · Plancia" };

export default async function Accedi({ searchParams }: { searchParams: Promise<{ da?: string }> }) {
  const { da = "/" } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Plancia</CardTitle>
          <CardDescription>Gli account li crea l&apos;amministratore: non c&apos;è registrazione.</CardDescription>
        </CardHeader>
        <CardContent>
          <ModuloAccesso da={da} />
        </CardContent>
      </Card>
    </main>
  );
}
