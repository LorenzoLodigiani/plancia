-- Plancia: workspace, accessi e indice.
-- Il repo collegato è la verità: documento, oggetto e legame si ricostruiscono da capo a ogni push.
-- Gli utenti leggono solo i workspace a cui hanno accesso (RLS). Le scritture passano dal server
-- con la chiave segreta: nessuna policy di scrittura per gli utenti, in V0.

-- ------------------------------------------------------------------ workspace e persone

create table public.workspace (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  repo text not null check (repo ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'),
  branch text not null default 'main',
  creato_il timestamptz not null default now(),
  unique (repo, branch)
);
comment on table public.workspace is 'Un repo collegato (owner/nome e branch).';

create table public.profilo (
  utente_id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  email_git text not null,
  amministratore boolean not null default false
);
comment on table public.profilo is 'Nome ed email usati come autore dei commit fatti dall''interfaccia.';

create table public.accesso (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  utente_id uuid not null references auth.users (id) on delete cascade,
  creato_il timestamptz not null default now(),
  primary key (workspace_id, utente_id)
);
create index accesso_utente on public.accesso (utente_id);

create table public.token_indicizzazione (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  hash text not null unique,
  nome text,
  creato_il timestamptz not null default now(),
  revocato_il timestamptz,
  usato_il timestamptz
);
comment on column public.token_indicizzazione.hash is 'SHA-256 esadecimale del token. Il token in chiaro non si salva.';

-- ------------------------------------------------------------------ indice

create table public.indicizzazione (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  commit_sha text,
  ricevuta_il timestamptz not null default now(),
  durata_ms integer,
  documenti integer not null,
  oggetti integer not null,
  legami integer not null,
  diagnostica jsonb not null default '[]'
);
create index indicizzazione_recenti on public.indicizzazione (workspace_id, ricevuta_il desc);

create table public.documento (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  chiave text not null,
  percorso text not null,
  area text,
  tipo text,
  titolo text not null,
  intestazioni jsonb not null default '[]',
  token integer not null,
  byte integer not null,
  contenuto text not null,
  primary key (workspace_id, chiave)
);

create table public.oggetto (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  chiave text not null,
  tipo text not null,
  id text,
  titolo text not null,
  stato text,
  campi jsonb not null default '{}',
  percorso text not null,
  riga integer not null,
  riga_fine integer not null,
  area text,
  primary key (workspace_id, chiave)
);
create index oggetto_tipo on public.oggetto (workspace_id, tipo);
create index oggetto_id on public.oggetto (workspace_id, id);

-- `da` e `a` sono chiavi di documento o di oggetto, oppure `id:<ID>` per un ID non risolto: niente chiavi esterne.
create table public.legame (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  da text not null,
  a text not null,
  tipo text not null check (tipo in ('link', 'cita', 'campo', 'contiene', 'sostituisce')),
  percorso text not null,
  riga integer not null,
  risolto boolean not null
);
create index legame_a on public.legame (workspace_id, a);
create index legame_da on public.legame (workspace_id, da);

-- ------------------------------------------------------------------ accesso (RLS)

-- security definer: evita che la policy di una tabella dipenda dalla RLS di `accesso`.
create function public.ha_accesso(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accesso where workspace_id = ws and utente_id = (select auth.uid())
  );
$$;

create function public.condivide_workspace(altro uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.accesso mio
    join public.accesso suo on suo.workspace_id = mio.workspace_id
    where mio.utente_id = (select auth.uid()) and suo.utente_id = altro
  );
$$;

revoke execute on function public.ha_accesso(uuid), public.condivide_workspace(uuid) from public, anon;
grant execute on function public.ha_accesso(uuid), public.condivide_workspace(uuid) to authenticated;

alter table public.workspace enable row level security;
alter table public.profilo enable row level security;
alter table public.accesso enable row level security;
alter table public.token_indicizzazione enable row level security;
alter table public.indicizzazione enable row level security;
alter table public.documento enable row level security;
alter table public.oggetto enable row level security;
alter table public.legame enable row level security;

create policy "chi ha accesso legge il workspace" on public.workspace
  for select to authenticated using (public.ha_accesso(id));
create policy "ognuno vede i propri accessi" on public.accesso
  for select to authenticated using (utente_id = (select auth.uid()));
create policy "si vedono i profili di chi condivide un workspace" on public.profilo
  for select to authenticated using (utente_id = (select auth.uid()) or public.condivide_workspace(utente_id));
create policy "chi ha accesso legge le indicizzazioni" on public.indicizzazione
  for select to authenticated using (public.ha_accesso(workspace_id));
create policy "chi ha accesso legge i documenti" on public.documento
  for select to authenticated using (public.ha_accesso(workspace_id));
create policy "chi ha accesso legge gli oggetti" on public.oggetto
  for select to authenticated using (public.ha_accesso(workspace_id));
create policy "chi ha accesso legge i legami" on public.legame
  for select to authenticated using (public.ha_accesso(workspace_id));
-- token_indicizzazione: nessuna policy, nessun utente lo legge. Solo il server.

-- ------------------------------------------------------------------ funzioni del server

-- Il workspace di un token valido, segnando l'uso. Null se il token non esiste o è revocato.
create function public.verifica_token(p_hash text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  update public.token_indicizzazione
  set usato_il = now()
  where hash = p_hash and revocato_il is null
  returning workspace_id;
$$;

-- Sostituisce l'indice di un workspace con quello prodotto da @plancia/core (tipo `Indice`).
-- Una funzione è una transazione sola: chi legge vede il vecchio indice o il nuovo, mai metà.
create function public.sostituisci_indice(
  p_workspace uuid,
  p_indice jsonb,
  p_commit text default null,
  p_durata_ms integer default null
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if jsonb_typeof(p_indice -> 'documenti') <> 'array'
    or jsonb_typeof(p_indice -> 'oggetti') <> 'array'
    or jsonb_typeof(p_indice -> 'legami') <> 'array' then
    raise exception 'indice non valido: servono documenti, oggetti e legami';
  end if;

  delete from public.legame where workspace_id = p_workspace;
  delete from public.oggetto where workspace_id = p_workspace;
  delete from public.documento where workspace_id = p_workspace;

  insert into public.documento (workspace_id, chiave, percorso, area, tipo, titolo, intestazioni, token, byte, contenuto)
  select p_workspace, d.chiave, d.percorso, d.area, d.tipo, d.titolo, coalesce(d.intestazioni, '[]'), d.token, d.byte, d.contenuto
  from jsonb_to_recordset(p_indice -> 'documenti') as d (
    chiave text, percorso text, area text, tipo text, titolo text, intestazioni jsonb, token integer, byte integer, contenuto text
  );

  insert into public.oggetto (workspace_id, chiave, tipo, id, titolo, stato, campi, percorso, riga, riga_fine, area)
  select p_workspace, o.chiave, o.tipo, o.id, o.titolo, o.stato, coalesce(o.campi, '{}'), o.percorso, o.riga, o."rigaFine", o.area
  from jsonb_to_recordset(p_indice -> 'oggetti') as o (
    chiave text, tipo text, id text, titolo text, stato text, campi jsonb, percorso text, riga integer, "rigaFine" integer, area text
  );

  insert into public.legame (workspace_id, da, a, tipo, percorso, riga, risolto)
  select p_workspace, l.da, l.a, l.tipo, l.percorso, l.riga, l.risolto
  from jsonb_to_recordset(p_indice -> 'legami') as l (
    da text, a text, tipo text, percorso text, riga integer, risolto boolean
  );

  insert into public.indicizzazione (workspace_id, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica)
  values (
    p_workspace,
    p_commit,
    p_durata_ms,
    jsonb_array_length(p_indice -> 'documenti'),
    jsonb_array_length(p_indice -> 'oggetti'),
    jsonb_array_length(p_indice -> 'legami'),
    coalesce(p_indice -> 'diagnostica', '[]')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.verifica_token(text), public.sostituisci_indice(uuid, jsonb, text, integer) from public, anon, authenticated;
grant execute on function public.verifica_token(text), public.sostituisci_indice(uuid, jsonb, text, integer) to service_role;
