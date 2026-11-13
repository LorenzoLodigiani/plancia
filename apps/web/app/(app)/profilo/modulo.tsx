"use client";

import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cambiaPassword } from "./azioni";

export function ModuloPassword() {
  const [esito, invia, inCorso] = useActionState(cambiaPassword, null);
  return (
    <form action={invia} className="grid max-w-sm gap-4">
      <div className="grid gap-2">
        <Label htmlFor="nuova">Nuova password</Label>
        <Input id="nuova" name="nuova" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="conferma">Ripeti la nuova password</Label>
        <Input id="conferma" name="conferma" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      {esito && (
        <Alert variant={esito.ok ? "default" : "destructive"}>
          <AlertDescription>{esito.messaggio}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={inCorso} className="w-fit">
        {inCorso ? "Salvataggio…" : "Cambia password"}
      </Button>
    </form>
  );
}
