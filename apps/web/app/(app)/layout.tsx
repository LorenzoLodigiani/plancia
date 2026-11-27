import type { ReactNode } from "react";
import { requireSession } from "@/lib/supabase";

/** The pages behind the sign-in. Each section picks its own structure (sidebar or simple header). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  return <>{children}</>;
}
