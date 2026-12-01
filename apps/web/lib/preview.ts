/**
 * Local preview: pages read the index from a JSON file (PLANCIA_PREVIEW), without sign-in, network or keys.
 * Never in production nor on Vercel. Kept apart from `supabase.ts` so the proxy and the service client can
 * ask without loading the cookies of Next.
 */
export function previewActive(): boolean {
  return Boolean(process.env.PLANCIA_PREVIEW) && process.env.NODE_ENV !== "production" && !process.env.VERCEL;
}
