"use client";

import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { accedi } from "./azioni";

export function ModuloAccesso({ da }: { da: string }) {
  const [errore, invia, inCorso] = useActionState(accedi, null);
  return (
    <form action={invia} className="grid gap-4">
      <input type="hidden" name="da" value={da} />
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {errore && (
        <Alert variant="destructive">
          <AlertDescription>{errore}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={inCorso} className="w-full">
        {inCorso ? "Accesso…" : "Accedi"}
      </Button>
    </form>
  );
}
