const { CLIENTS, PROFILES, CASES } = require('../portfolio.js');

const monthlySimulation = require('../december-solution.js');
const payload = JSON.stringify({ clients: CLIENTS, profiles: PROFILES, cases: CASES, monthlySimulation }).replaceAll("'", "''");
process.stdout.write(`insert into public.coordination_demo_portfolio (id, payload)
values ('scale-v1', '${payload}'::jsonb)
on conflict (id) do update set payload = excluded.payload;\n`);
