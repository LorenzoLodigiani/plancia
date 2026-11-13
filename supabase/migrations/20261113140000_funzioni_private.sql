-- Le funzioni d'appoggio della RLS sono security definer: si tengono fuori dallo schema esposto
-- dall'API (public), così non sono richiamabili come /rest/v1/rpc/... Le policy le seguono da sole.
create schema if not exists privato;
revoke all on schema privato from public;
grant usage on schema privato to authenticated;

alter function public.ha_accesso(uuid) set schema privato;
alter function public.condivide_workspace(uuid) set schema privato;

-- rls_auto_enable() la installa Supabase nei progetti nuovi (attiva la RLS sulle tabelle create):
-- la chiama solo il sistema, nessun utente deve poterla eseguire.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
