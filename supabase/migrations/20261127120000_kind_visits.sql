-- Three additions: what a status means, decided by the indexer (item.kind); the document an archived item
-- belongs to (item.home); and a count of the days each user opens Plancia, so that "is it used?" has a
-- number instead of an impression.

-- ---------------------------------------------------------------- item.kind and item.home

alter table public.item add column kind text check (kind in ('done', 'inProgress', 'blocked', 'open', 'todo'));
comment on column public.item.kind is 'What the status means, from the schema''s status_words and the built-in words. Null without a status.';

alter table public.item add column home text;
comment on column public.item.home is 'Path of the document the item belongs to when it sits elsewhere (a done step in an archive keeps its phase). Null when at home.';

-- Same function as before, plus `kind` and `home`.
create or replace function public.replace_index(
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

  insert into public.item (workspace_id, key, type, id, title, status, kind, fields, path, line, end_line, area, section, home, elsewhere)
  select p_workspace, o.key, o.type, o.id, o.title, o.status, o.kind, coalesce(o.fields, '{}'), o.path, o.line, o."endLine", o.area, o.section, o.home, coalesce(o.elsewhere, '[]')
  from jsonb_to_recordset(p_index -> 'items') as o (
    key text, type text, id text, title text, status text, kind text, fields jsonb, path text, line integer, "endLine" integer, area text, section text, home text, elsewhere jsonb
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

-- ---------------------------------------------------------------- visits

-- One row per user, day and workspace (null = the overview of all projects). Written by the server only.
create table public.visit (
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id uuid references public.workspace (id) on delete cascade,
  day date not null,
  views integer not null default 1
);
create unique index visit_once on public.visit (user_id, day, coalesce(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid));
comment on table public.visit is 'Days on which a user opened Plancia, per workspace: the measure for "is it used?".';

alter table public.visit enable row level security;
-- No policy: no user reads or writes it. Only the server, with the secret key.
revoke all on public.visit from anon, authenticated;
grant select, insert, update, delete on public.visit to service_role;

create function public.record_visit(p_user uuid, p_workspace uuid default null)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.visit (user_id, workspace_id, day)
  values (p_user, p_workspace, (now() at time zone 'utc')::date)
  on conflict (user_id, day, (coalesce(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  do update set views = public.visit.views + 1;
$$;

revoke execute on function public.record_visit(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_visit(uuid, uuid) to service_role;
