import { after } from "next/server";
import { serviceClient } from "./supabase-service";
import { previewActive } from "./supabase";

/**
 * Counts that a user opened Plancia today (a workspace, or the overview when `workspace` is null).
 * It runs after the response and never breaks a page: it is a measure, not a feature.
 * Read it with `npm run admin -w @plancia/web -- usage`.
 */
export function recordVisit(userId: string, workspace: string | null): void {
  if (previewActive()) return;
  after(async () => {
    try {
      const { error } = await serviceClient().rpc("record_visit", { p_user: userId, p_workspace: workspace });
      if (error) console.error("visit not recorded", error.message);
    } catch (e) {
      console.error("visit not recorded", e);
    }
  });
}
