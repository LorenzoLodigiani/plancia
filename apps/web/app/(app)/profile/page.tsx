import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PaginaSemplice } from "@/components/plancia/testata-semplice";
import { richiediSessione } from "@/lib/supabase";
import { ModuloPassword } from "./modulo";

export const metadata = { title: "Profilo · Plancia" };

export default async function Profilo() {
  const { utente } = await richiediSessione();
  return (
    <PaginaSemplice>
      <h1 className="text-2xl font-semibold tracking-tight">Profilo</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {utente.nome}
            {utente.amministratore && <Badge variant="secondary">amministratore</Badge>}
          </CardTitle>
          <CardDescription>{utente.email} · nome ed email sono anche l&apos;autore dei commit che farai dall&apos;interfaccia.</CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Almeno 12 caratteri.</CardDescription>
        </CardHeader>
        <CardContent>
          <ModuloPassword />
        </CardContent>
      </Card>
    </PaginaSemplice>
  );
}
