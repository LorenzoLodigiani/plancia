import type { ReactNode } from "react";
import { richiediSessione } from "@/lib/supabase";

/** Le pagine dietro il login. La struttura (barra laterale o testata semplice) la sceglie ogni sezione. */
export default async function LayoutApp({ children }: { children: ReactNode }) {
  await richiediSessione();
  return <>{children}</>;
}
