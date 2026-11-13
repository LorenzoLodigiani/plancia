"use client";

import { useActionState } from "react";
import { accedi } from "./azioni";

export function ModuloAccesso({ da }: { da: string }) {
  const [errore, invia, inCorso] = useActionState(accedi, null);
  return (
    <form action={invia} className="modulo">
      <input type="hidden" name="da" value={da} />
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required autoFocus />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {errore && <p className="errore" role="alert">{errore}</p>}
      <button type="submit" disabled={inCorso}>{inCorso ? "Accesso…" : "Accedi"}</button>
    </form>
  );
}
