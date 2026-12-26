-- Esquema separado para Los Muñozes.
-- No toca las tablas de la otra app, que siguen en public.
-- Pegad esto en el SQL Editor de Supabase y ejecutadlo.

create schema if not exists los_munozes;

grant usage on schema los_munozes to anon, authenticated, service_role;

create table if not exists los_munozes.family_state (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table los_munozes.family_state enable row level security;

drop policy if exists "munozes read" on los_munozes.family_state;
drop policy if exists "munozes insert" on los_munozes.family_state;
drop policy if exists "munozes update" on los_munozes.family_state;

create policy "munozes read"
  on los_munozes.family_state for select
  to anon, authenticated
  using (true);

create policy "munozes insert"
  on los_munozes.family_state for insert
  to anon, authenticated
  with check (true);

create policy "munozes update"
  on los_munozes.family_state for update
  to anon, authenticated
  using (true)
  with check (true);

grant select, insert, update on los_munozes.family_state to anon, authenticated;
grant all on los_munozes.family_state to service_role;

insert into los_munozes.family_state (id, payload)
values (
  'los-munozes',
  '{"people":[],"parentLinks":[],"partnerLinks":[],"siblingLinks":[],"photos":[],"stories":[]}'::jsonb
)
on conflict (id) do nothing;

-- Después, en Supabase:
-- 1. Settings > API > Exposed schemas: añadid los_munozes
-- 2. Database > Publications / Realtime: activad la tabla los_munozes.family_state
