-- Everything in English. The tables that hold data that cannot be rebuilt (workspaces, profiles, access,
-- tokens) are renamed in place; the index tables are dropped and created again, because the index is
-- rebuilt from the repo on the next push. Also: old indexing runs are trimmed (the last 20 per workspace).

-- ---------------------------------------------------------------- drop the old index and functions

drop function if exists public.sostituisci_indice(uuid, jsonb, text, integer);
drop function if exists public.verifica_token(text);
drop table if exists public.legame, public.oggetto, public.documento, public.indicizzazione, public.commit cascade;

drop policy if exists "chi ha accesso legge il workspace" on public.workspace;
drop policy if exists "ognuno vede i propri accessi" on public.accesso;
drop policy if exists "si vedono i profili di chi condivide un workspace" on public.profilo;
drop function if exists privato.ha_accesso(uuid);
drop function if exists privato.condivide_workspace(uuid);
drop schema if exists privato;

-- ---------------------------------------------------------------- rename what holds data

alter table public.workspace rename column nome to name;
alter table public.workspace rename column creato_il to created_at;
comment on table public.workspace is 'A linked repo (owner/name and branch).';

alter table public.profilo rename to profile;
alter table public.profile rename column utente_id to user_id;
alter table public.profile rename column nome to name;
alter table public.profile rename column email_git to git_email;
alter table public.profile rename column amministratore to is_admin;
comment on table public.profile is 'Name and email used as the author of commits made from the interface.';

alter table public.accesso rename to access;
alter table public.access rename column utente_id to user_id;
alter table public.access rename column creato_il to created_at;
alter index public.accesso_utente rename to access_user;

alter table public.token_indicizzazione rename to indexing_token;
alter table public.indexing_token rename column nome to name;
alter table public.indexing_token rename column creato_il to created_at;
alter table public.indexing_token rename column revocato_il to revoked_at;
alter table public.indexing_token rename column usato_il to used_at;
comment on column public.indexing_token.hash is 'Hex SHA-256 of the token. The token itself is never stored.';

-- ---------------------------------------------------------------- index tables

create table public.indexing (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  commit_sha text,
  received_at timestamptz not null default now(),
  duration_ms integer,
  documents integer not null,
  items integer not null,
  relations integer not null,
  diagnostics jsonb not null default '[]',
  views jsonb not null default '[]',
  labels jsonb not null default '{}',
  category text,
  roles jsonb not null default '{}',
  summary jsonb
);
create index indexing_recent on public.indexing (workspace_id, received_at desc);
comment on table public.indexing is 'One row per indexing run; the overview reads only the latest of each workspace.';

create table public.document (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  key text not null,
  path text not null,
  area text,
  type text,
  title text not null,
  headings jsonb not null default '[]',
  tokens integer not null,
  bytes integer not null,
  content text not null,
  primary key (workspace_id, key)
);

create table public.item (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  key text not null,
  type text not null,
  id text,
  title text not null,
  status text,
  fields jsonb not null default '{}',
  path text not null,
  line integer not null,
  end_line integer not null,
  area text,
  section text,
  elsewhere jsonb not null default '[]',
  primary key (workspace_id, key)
);
create index item_type on public.item (workspace_id, type);
create index item_id on public.item (workspace_id, id);

create table public.relation (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  "from" text not null,
  "to" text not null,
  kind text not null check (kind in ('link', 'cites', 'field', 'contains', 'supersedes')),
  path text not null,
  line integer not null,
  resolved boolean not null
);
create index relation_to on public.relation (workspace_id, "to");
create index relation_from on public.relation (workspace_id, "from");

create table public.commit_log (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  sha text not null,
  author text not null,
  date timestamptz not null,
  message text not null,
  files text[] not null default '{}',
  primary key (workspace_id, sha)
);
create index commit_log_recent on public.commit_log (workspace_id, date desc);

-- ---------------------------------------------------------------- access rules

-- Security definer functions live in a schema the API does not expose.
create schema internal;
revoke all on schema internal from public;
grant usage on schema internal to authenticated;

create function internal.has_access(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.access where workspace_id = ws and user_id = (select auth.uid()));
$$;

create function internal.shares_workspace(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.access mine
    join public.access theirs on theirs.workspace_id = mine.workspace_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = other
  );
$$;

revoke execute on function internal.has_access(uuid), internal.shares_workspace(uuid) from public, anon;
grant execute on function internal.has_access(uuid), internal.shares_workspace(uuid) to authenticated;

alter table public.indexing enable row level security;
alter table public.document enable row level security;
alter table public.item enable row level security;
alter table public.relation enable row level security;
alter table public.commit_log enable row level security;

create policy "members read the workspace" on public.workspace
  for select to authenticated using (internal.has_access(id));
create policy "users see their own access" on public.access
  for select to authenticated using (user_id = (select auth.uid()));
create policy "users see the profiles of people they share a workspace with" on public.profile
  for select to authenticated using (user_id = (select auth.uid()) or internal.shares_workspace(user_id));
create policy "members read indexing runs" on public.indexing
  for select to authenticated using (internal.has_access(workspace_id));
create policy "members read documents" on public.document
  for select to authenticated using (internal.has_access(workspace_id));
create policy "members read items" on public.item
  for select to authenticated using (internal.has_access(workspace_id));
create policy "members read relations" on public.relation
  for select to authenticated using (internal.has_access(workspace_id));
create policy "members read commits" on public.commit_log
  for select to authenticated using (internal.has_access(workspace_id));

-- New Supabase projects give no default privileges on public tables: every grant is written here.
grant select on public.indexing, public.document, public.item, public.relation, public.commit_log to authenticated;
grant select, insert, update, delete on public.indexing, public.document, public.item, public.relation, public.commit_log to service_role;
revoke all on public.indexing, public.document, public.item, public.relation, public.commit_log from anon;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------- functions for the server

-- The workspace of a token, or null if it does not exist or was revoked; records when it was used.
create function public.verify_token(p_hash text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  update public.indexing_token
  set used_at = now()
  where hash = p_hash and revoked_at is null
  returning workspace_id;
$$;

-- Replaces the index of a workspace in one transaction. Commits are added (the ones already seen stay);
-- commits older than 90 days and indexing runs beyond the last 20 are removed.
create function public.replace_index(
  p_workspace uuid,
  p_index jsonb,
  p_commit text default null,
  p_duration_ms integer default null
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if jsonb_typeof(p_index -> 'documents') <> 'array'
    or jsonb_typeof(p_index -> 'items') <> 'array'
    or jsonb_typeof(p_index -> 'relations') <> 'array' then
    raise exception 'invalid index: documents, items and relations are required';
  end if;

  delete from public.relation where workspace_id = p_workspace;
  delete from public.item where workspace_id = p_workspace;
  delete from public.document where workspace_id = p_workspace;

  insert into public.document (workspace_id, key, path, area, type, title, headings, tokens, bytes, content)
  select p_workspace, d.key, d.path, d.area, d.type, d.title, coalesce(d.headings, '[]'), d.tokens, d.bytes, d.content
  from jsonb_to_recordset(p_index -> 'documents') as d (
    key text, path text, area text, type text, title text, headings jsonb, tokens integer, bytes integer, content text
  );

  insert into public.item (workspace_id, key, type, id, title, status, fields, path, line, end_line, area, section, elsewhere)
  select p_workspace, o.key, o.type, o.id, o.title, o.status, coalesce(o.fields, '{}'), o.path, o.line, o."endLine", o.area, o.section, coalesce(o.elsewhere, '[]')
  from jsonb_to_recordset(p_index -> 'items') as o (
    key text, type text, id text, title text, status text, fields jsonb, path text, line integer, "endLine" integer, area text, section text, elsewhere jsonb
  );

  insert into public.relation (workspace_id, "from", "to", kind, path, line, resolved)
  select p_workspace, l."from", l."to", l.kind, l.path, l.line, l.resolved
  from jsonb_to_recordset(p_index -> 'relations') as l (
    "from" text, "to" text, kind text, path text, line integer, resolved boolean
  );

  insert into public.commit_log (workspace_id, sha, author, date, message, files)
  select p_workspace, c.sha, c.author, c.date, c.message, coalesce(c.files, '{}')
  from jsonb_to_recordset(coalesce(p_index -> 'commits', '[]')) as c (
    sha text, author text, date timestamptz, message text, files text[]
  )
  on conflict (workspace_id, sha) do nothing;
  delete from public.commit_log where workspace_id = p_workspace and date < now() - interval '90 days';

  insert into public.indexing (workspace_id, commit_sha, duration_ms, documents, items, relations, diagnostics, views, labels, category, roles, summary)
  values (
    p_workspace,
    p_commit,
    p_duration_ms,
    jsonb_array_length(p_index -> 'documents'),
    jsonb_array_length(p_index -> 'items'),
    jsonb_array_length(p_index -> 'relations'),
    coalesce(p_index -> 'diagnostics', '[]'),
    coalesce(p_index -> 'views', '[]'),
    coalesce(p_index -> 'labels', '{}'),
    p_index ->> 'category',
    coalesce(p_index -> 'roles', '{}'),
    p_index -> 'summary'
  )
  returning id into v_id;

  delete from public.indexing
  where workspace_id = p_workspace
    and id not in (select id from public.indexing where workspace_id = p_workspace order by received_at desc, id desc limit 20);

  return v_id;
end;
$$;

revoke execute on function public.verify_token(text), public.replace_index(uuid, jsonb, text, integer) from public, anon, authenticated;
grant execute on function public.verify_token(text), public.replace_index(uuid, jsonb, text, integer) to service_role;
