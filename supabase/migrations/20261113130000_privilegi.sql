-- Privilegi espliciti. Nei progetti Supabase nuovi le tabelle di public non sono più concesse in
-- automatico ad anon, authenticated e service_role: senza questi grant la RLS non arriva nemmeno a decidere.

-- Gli utenti leggono (la RLS sceglie quali righe); i token non li leggono mai.
grant select on public.workspace, public.profilo, public.accesso, public.indicizzazione,
  public.documento, public.oggetto, public.legame to authenticated;

-- Il server scrive l'indice e amministra workspace, utenti, accessi e token.
grant select, insert, update, delete on public.workspace, public.profilo, public.accesso,
  public.token_indicizzazione, public.indicizzazione, public.documento, public.oggetto, public.legame to service_role;
grant usage, select on all sequences in schema public to service_role;

-- anon: niente.
revoke all on public.workspace, public.profilo, public.accesso, public.token_indicizzazione,
  public.indicizzazione, public.documento, public.oggetto, public.legame from anon;
