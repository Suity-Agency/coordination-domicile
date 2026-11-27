create table public.coordination_demo_scenarios (
  scenario_id text primary key check (scenario_id in ('reference', 'absence', 'qualification', 'distance')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

comment on table public.coordination_demo_scenarios is 'Scénarios fictifs de Coordination Domicile destinés à la démonstration.';

alter table public.coordination_demo_scenarios enable row level security;
revoke all privileges on table public.coordination_demo_scenarios from public, anon, authenticated;
grant select on table public.coordination_demo_scenarios to anon;

create policy "Demo scenarios are read-only"
  on public.coordination_demo_scenarios
  for select to anon
  using (true);
