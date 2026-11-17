-- Panoramica di tutti i progetti: categoria del progetto, ruolo dei tipi e sintesi calcolata con l'indice.
-- La panoramica legge solo l'ultima indicizzazione di ogni workspace, non gli oggetti.
alter table public.indicizzazione add column categoria text;
alter table public.indicizzazione add column ruoli jsonb not null default '{}';
alter table public.indicizzazione add column sintesi jsonb;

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

  insert into public.oggetto (workspace_id, chiave, tipo, id, titolo, stato, campi, percorso, riga, riga_fine, area, sezione, altrove)
  select p_workspace, o.chiave, o.tipo, o.id, o.titolo, o.stato, coalesce(o.campi, '{}'), o.percorso, o.riga, o."rigaFine", o.area, o.sezione, coalesce(o.altrove, '[]')
  from jsonb_to_recordset(p_indice -> 'oggetti') as o (
    chiave text, tipo text, id text, titolo text, stato text, campi jsonb, percorso text, riga integer, "rigaFine" integer, area text, sezione text, altrove jsonb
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

  insert into public.indicizzazione (workspace_id, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica, viste, etichette, categoria, ruoli, sintesi)
  values (
    p_workspace,
    p_commit,
    p_durata_ms,
    jsonb_array_length(p_indice -> 'documenti'),
    jsonb_array_length(p_indice -> 'oggetti'),
    jsonb_array_length(p_indice -> 'legami'),
    coalesce(p_indice -> 'diagnostica', '[]'),
    coalesce(p_indice -> 'viste', '[]'),
    coalesce(p_indice -> 'etichette', '{}'),
    p_indice ->> 'categoria',
    coalesce(p_indice -> 'ruoli', '{}'),
    p_indice -> 'sintesi'
  )
  returning id into v_id;

  return v_id;
end;
$$;
