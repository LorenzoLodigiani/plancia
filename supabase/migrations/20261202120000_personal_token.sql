-- Personal tokens: an agent reads the overview of every project its user has access to, with one call
-- (`plancia overview`, and `plancia today` when the user set it up). A personal token belongs to a user,
-- not to a workspace, and only reads: it never sends an index. Like the indexing tokens, only the hash is kept.

create table public.personal_token (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  hash text not null unique,
  name text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  used_at timestamptz
);
create index personal_token_user on public.personal_token (user_id);
comment on table public.personal_token is 'A user''s token for reading the overview of their projects from the command line. Only the server reads it.';
comment on column public.personal_token.hash is 'Hex SHA-256 of the token. The token itself is never stored.';

alter table public.personal_token enable row level security;
-- No policy: no user reads or writes it. Only the server, with the secret key.
revoke all on public.personal_token from anon, authenticated;
grant select, insert, update, delete on public.personal_token to service_role;

-- The overview of a token's user, or null if the token does not exist or was revoked; records when it was used.
-- One entry per workspace the user has access to, with its latest indexing run: what the overview screen
-- reads, never the items. Ordered by name.
create function public.personal_overview(p_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid;
begin
  update public.personal_token
  set used_at = now()
  where hash = p_hash and revoked_at is null
  returning user_id into v_user;
  if v_user is null then
    return null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', w.name,
      'repo', w.repo,
      'branch', w.branch,
      'indexedAt', i.received_at,
      'commit', i.commit_sha,
      'category', i.category,
      'summary', i.summary,
      'indexError', w.index_error,
      'indexErrorAt', w.index_error_at
    ) order by w.name)
    from public.access a
    join public.workspace w on w.id = a.workspace_id
    left join lateral (
      select received_at, commit_sha, category, summary
      from public.indexing
      where workspace_id = w.id
      order by received_at desc, id desc
      limit 1
    ) i on true
    where a.user_id = v_user
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.personal_overview(text) from public, anon, authenticated;
grant execute on function public.personal_overview(text) to service_role;
