-- The GitHub App of this Plancia (D24): created from the web app with GitHub's manifest flow, it receives the
-- pushes of the repos it is installed on and the web app indexes them. One row: an instance has one App.
-- Its keys are secrets: only the server reads and writes them, with the secret key. No user ever sees the row.

create table public.github_app (
  id smallint primary key default 1 check (id = 1),
  app_id bigint not null,
  slug text not null,
  name text not null,
  html_url text not null,
  owner text not null,
  client_id text not null,
  client_secret text not null,
  webhook_secret text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);

-- Row level security with no policy: invisible to every role but the server's, which bypasses it.
alter table public.github_app enable row level security;
revoke all on public.github_app from public, anon, authenticated;
grant select, insert, update, delete on public.github_app to service_role;

comment on table public.github_app is 'The GitHub App of the instance (D24): its id and secrets, read only by the server.';
