-- Sincronização entre aparelhos.
-- Cada "casa" é identificada pelo hash SHA-256 de um código secreto de 12 caracteres.
-- O acesso é feito só por funções RPC (security definer) que exigem o código;
-- as tabelas não ficam expostas para o cliente (RLS ligado, sem políticas).
create extension if not exists pgcrypto with schema extensions;

create sequence public.sync_seq;

create table public.households (
  key text primary key,
  created_at timestamptz not null default now()
);

create table public.records (
  household text not null references public.households(key) on delete cascade,
  kind text not null check (kind in ('bill', 'payment')),
  id text not null,
  data jsonb not null,
  updated_at bigint not null,          -- relógio do cliente (ms): vence o mais recente
  seq bigint not null default nextval('public.sync_seq'),  -- cursor de sincronização
  primary key (household, kind, id)
);
create index records_household_seq on public.records (household, seq);

alter table public.households enable row level security;
alter table public.records enable row level security;
revoke all on public.households, public.records from anon, authenticated;
revoke all on sequence public.sync_seq from anon, authenticated;

create or replace function public.hh_key(p_code text) returns text
language sql immutable set search_path = ''
as $$ select encode(extensions.digest(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex') $$;

create or replace function public.create_household(p_code text) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if length(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) < 12 then
    raise exception 'codigo_curto';
  end if;
  insert into public.households(key) values (public.hh_key(p_code)) on conflict do nothing;
  return true;
end $$;

-- Envia as alterações locais (last-write-wins) e devolve tudo que mudou depois do cursor.
create or replace function public.sync(p_code text, p_since bigint, p_records jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  k text := public.hh_key(p_code);
  r jsonb;
  out_records jsonb;
  out_cursor bigint;
begin
  -- trava a casa: sincronizações da mesma casa rodam uma de cada vez (cursor consistente)
  perform 1 from public.households where key = k for update;
  if not found then
    raise exception 'casa_nao_encontrada';
  end if;
  if jsonb_array_length(coalesce(p_records, '[]'::jsonb)) > 5000 then
    raise exception 'muitos_registros';
  end if;

  for r in select * from jsonb_array_elements(coalesce(p_records, '[]'::jsonb)) loop
    insert into public.records (household, kind, id, data, updated_at)
    values (k, r->>'kind', r->'data'->>'id', r->'data', (r->'data'->>'updatedAt')::bigint)
    on conflict (household, kind, id) do update
      set data = excluded.data,
          updated_at = excluded.updated_at,
          seq = nextval('public.sync_seq')
      where public.records.updated_at < excluded.updated_at;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'data', data) order by seq), '[]'::jsonb),
         coalesce(max(seq), p_since)
    into out_records, out_cursor
    from public.records
   where household = k and seq > p_since;

  return jsonb_build_object('records', out_records, 'cursor', out_cursor);
end $$;

revoke execute on function public.hh_key(text) from public, anon, authenticated;
revoke execute on function public.create_household(text) from public;
revoke execute on function public.sync(text, bigint, jsonb) from public;
grant execute on function public.create_household(text) to anon, authenticated;
grant execute on function public.sync(text, bigint, jsonb) to anon, authenticated;
