-- Notificações Web Push para o app web (iPhone).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Chaves VAPID (preenchidas fora do repositório; ver supabase/README.md)
create table private.config (key text primary key, value text not null);

create table public.push_subscriptions (
  endpoint text primary key,
  household text not null references public.households(key) on delete cascade,
  subscription jsonb not null,
  person_name text not null default '',
  notify_hour int not null default 9 check (notify_hour between 0 and 23),
  days_before int not null default 2 check (days_before between 1 and 7),
  notify_due_day boolean not null default true,
  notify_overdue boolean not null default true,
  notify_partner boolean not null default true,
  tz text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Evita mandar o mesmo aviso duas vezes
create table public.push_sent (
  endpoint text not null references public.push_subscriptions(endpoint) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (endpoint, key)
);

alter table public.push_subscriptions enable row level security;
alter table public.push_sent enable row level security;
revoke all on public.push_subscriptions, public.push_sent from anon, authenticated;

create or replace function public.register_push(
  p_code text, p_subscription jsonb, p_name text, p_hour int, p_days int,
  p_due_day boolean, p_overdue boolean, p_partner boolean, p_tz text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare k text := public.hh_key(p_code);
begin
  if not exists (select 1 from public.households where key = k) then
    raise exception 'casa_nao_encontrada';
  end if;
  if coalesce(p_subscription->>'endpoint', '') !~ '^https://' then
    raise exception 'inscricao_invalida';
  end if;
  insert into public.push_subscriptions as s
    (endpoint, household, subscription, person_name, notify_hour, days_before,
     notify_due_day, notify_overdue, notify_partner, tz)
  values (p_subscription->>'endpoint', k, p_subscription, left(coalesce(p_name, ''), 30),
     least(greatest(coalesce(p_hour, 9), 0), 23), least(greatest(coalesce(p_days, 2), 1), 7),
     coalesce(p_due_day, true), coalesce(p_overdue, true), coalesce(p_partner, true),
     coalesce(nullif(p_tz, ''), 'America/Sao_Paulo'))
  on conflict (endpoint) do update set
     household = excluded.household, subscription = excluded.subscription,
     person_name = excluded.person_name, notify_hour = excluded.notify_hour,
     days_before = excluded.days_before, notify_due_day = excluded.notify_due_day,
     notify_overdue = excluded.notify_overdue, notify_partner = excluded.notify_partner,
     tz = excluded.tz, updated_at = now();
  return true;
end $$;

create or replace function public.unregister_push(p_endpoint text) returns boolean
language sql security definer set search_path = ''
as $$ delete from public.push_subscriptions where endpoint = p_endpoint; select true $$;

create or replace function public.get_push_config() returns jsonb
language sql security definer set search_path = ''
as $$ select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from private.config $$;

revoke execute on function public.register_push(text, jsonb, text, int, int, boolean, boolean, boolean, text) from public;
revoke execute on function public.unregister_push(text) from public;
revoke execute on function public.get_push_config() from public, anon, authenticated;
grant execute on function public.register_push(text, jsonb, text, int, int, boolean, boolean, boolean, text) to anon, authenticated;
grant execute on function public.unregister_push(text) to anon, authenticated;
grant execute on function public.get_push_config() to service_role;
grant select, insert, update, delete on public.push_subscriptions, public.push_sent to service_role;
grant select on public.records, public.households to service_role;
