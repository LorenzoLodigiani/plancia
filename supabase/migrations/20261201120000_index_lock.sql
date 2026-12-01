-- Two indexings of one workspace no longer overlap: replace_index takes a lock per workspace for its
-- transaction. A push that could not be indexed (a schema that does not parse, an index too large) is
-- kept on the workspace, so the people see it on the screen of the index, and the next good one clears it.
-- The function is otherwise the one of 20261127120000_kind_visits.sql.

alter table public.workspace
  add column index_error text,
  add column index_error_at timestamptz,
  add column index_error_commit text;
comment on column public.workspace.index_error is 'Why the last push was not indexed; null once a push is indexed. Written by the server only.';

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
  -- One indexing at a time per workspace: two pushes close together would otherwise both delete, then
  -- both insert, and leave the relations doubled until the next push. The lock ends with the transaction.
  perform pg_advisory_xact_lock(hashtextextended('replace_index:' || p_workspace::text, 0));

  if jsonb_typeof(p_index -> 'documents') <> 'array'
    or jsonb_typeof(p_index -> 'items') <> 'array'
    or jsonb_typeof(p_index -> 'relations') <> 'array' then
    raise exception 'invalid index: documents, items and relations are required';
  end if;

  update public.workspace set index_error = null, index_error_at = null, index_error_commit = null where id = p_workspace;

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
