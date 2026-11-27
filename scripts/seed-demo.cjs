const { SCENARIOS, demo } = require('../planning.js');

const tuples = SCENARIOS.map(({ id }) => {
  const sample = demo(id);
  const payload = JSON.stringify({ ...sample, trips: [...sample.trips] }).replaceAll("'", "''");
  return `  ('${id}', '${payload}'::jsonb)`;
});

process.stdout.write(`insert into public.coordination_demo_scenarios (scenario_id, payload)
values
${tuples.join(',\n')}
on conflict (scenario_id) do update set payload = excluded.payload;\n`);
