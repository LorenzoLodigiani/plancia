"use client";

import { useActionState } from "react";
import { cambiaPassword } from "./azioni";

export function ModuloPassword() {
  const [esito, invia, inCorso] = useActionState(cambiaPassword, null);
  return (
    <form action={invia} className="modulo">
      <label>
        Nuova password
        <input name="nuova" type="password" autoComplete="new-password" minLength={12} required />
      </label>
      <label>
        Ripeti la nuova password
        <input name="conferma" type="password" autoComplete="new-password" minLength={12} required />
      </label>
      {esito && <p className={esito.ok ? "ok" : "errore"} role="status">{esito.messaggio}</p>}
      <button type="submit" disabled={inCorso}>{inCorso ? "Salvataggio…" : "Cambia password"}</button>
    </form>
  );
}
