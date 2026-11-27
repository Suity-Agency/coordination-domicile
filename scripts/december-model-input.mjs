import catalog from '../portfolio.js';
import { decemberInputs, inputStamp } from '../december-inputs.mjs';
import planning from '../planning.js';
import solution from '../december-solution.js';
import { scenarioCatalog,referenceKey } from '../coverage-options.mjs';
const base={clients:catalog.CLIENTS,profiles:catalog.PROFILES,cases:catalog.CASES};
const variant=process.argv[2];
const diagnostic=['staff','placement'].includes(variant);
const {clients,profiles,cases}=variant && !diagnostic ? scenarioCatalog(base,variant) : base;
const model={clients,profiles,cases,days:{},stamp:inputStamp({clients,profiles,cases}),
  referenceKey:referenceKey(base,solution.assignments),pinned:variant && !diagnostic ? solution.assignments : {}};
for(const [date,day] of decemberInputs({clients,profiles,cases})) {
  const places=[...new Set([...profiles.map(p=>p.base),...clients.filter(c=>c.requests.some(r=>r.date===date)).map(c=>c.id),...day.fixed.map(v=>v.place)])];
  model.days[date]={windows:Object.fromEntries(day.windows),fixed:day.fixed,places,
    trips:places.map(a=>places.map(b=>day.travel(a,b)))};
}
for(const p of profiles) {
  p.capacity=planning.monthBalance(p,'2026-12',catalog.fixedMonthMinutes(cases,p.id,'2026-12')).remaining;
}
process.stdout.write(JSON.stringify(model));
