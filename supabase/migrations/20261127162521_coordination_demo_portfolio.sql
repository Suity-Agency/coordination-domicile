create table public.coordination_demo_portfolio (
  id text primary key check (id = 'scale-v1'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  report jsonb check (report is null or jsonb_typeof(report) = 'object')
);

comment on table public.coordination_demo_portfolio is 'Catalogue fictif et résultat de démonstration GPT‑6.2 Astra.';

alter table public.coordination_demo_portfolio enable row level security;
revoke all privileges on table public.coordination_demo_portfolio from public, anon, authenticated;
grant select on table public.coordination_demo_portfolio to anon;

create policy "Portfolio demo is read-only"
  on public.coordination_demo_portfolio
  for select to anon
  using (true);
