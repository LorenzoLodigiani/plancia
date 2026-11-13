-- "Cosa è cambiato da ieri" e viste dello schema.
-- I commit si accumulano (si tengono 90 giorni); documenti, oggetti e legami restano ricostruiti da capo.

create table public.commit (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  sha text not null,
  autore text not null,
  data timestamptz not null,
  messaggio text not null,
  file text[] not null default '{}',
  primary key (workspace_id, sha)
);
create index commit_recenti on public.commit (workspace_id, data desc);

alter table public.commit enable row level security;
create policy "chi ha accesso legge i commit" on public.commit
  for select to authenticated using (privato.ha_accesso(workspace_id));
grant select on public.commit to authenticated;
grant select, insert, update, delete on public.commit to service_role;
revoke all on public.commit from anon;

-- Le viste dichiarate nello schema arrivano con ogni indicizzazione.
alter table public.indicizzazione add column viste jsonb not null default '[]';

create or replace function public.sostituisci_indice(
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

  -- I commit nuovi si aggiungono; quelli già visti restano come sono.
  insert into public.commit (workspace_id, sha, autore, data, messaggio, file)
  select p_workspace, c.sha, c.autore, c.data, c.messaggio, coalesce(c.file, '{}')
  from jsonb_to_recordset(coalesce(p_indice -> 'commit', '[]')) as c (
    sha text, autore text, data timestamptz, messaggio text, file text[]
  )
  on conflict (workspace_id, sha) do nothing;
  delete from public.commit where workspace_id = p_workspace and data < now() - interval '90 days';

  insert into public.indicizzazione (workspace_id, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica, viste)
  values (
    p_workspace,
    p_commit,
    p_durata_ms,
    jsonb_array_length(p_indice -> 'documenti'),
    jsonb_array_length(p_indice -> 'oggetti'),
    jsonb_array_length(p_indice -> 'legami'),
    coalesce(p_indice -> 'diagnostica', '[]'),
    coalesce(p_indice -> 'viste', '[]')
  )
  returning id into v_id;

  return v_id;
end;
$$;
