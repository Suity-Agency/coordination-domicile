import assert from 'node:assert/strict';
import portfolio from '../portfolio.js';
import planning from '../planning.js';
import { buildMonth, causes } from '../monthly-project.mjs';
import { prepare, assessDraft } from '../benchmark/scale-controls.mjs';

const catalog = { clients: portfolio.CLIENTS, profiles: portfolio.PROFILES, cases: portfolio.CASES };
const month = '2026-12';
const report = buildMonth(catalog,month);
const credits = {};
const clientCredits = {};
assert.equal(report.jobs.length,catalog.clients.flatMap(c=>c.requests).length);
assert.equal(new Set(report.jobs.map(j=>j.client.id)).size,200);
assert.equal(new Set(report.jobs.map(j=>j.id)).size,report.jobs.length);
assert.equal(report.staff.length,40);
assert.equal(report.coveredMinutes+report.openMinutes,report.demand);
for (const j of report.open) assert.ok(causes[j.reason]);
for (const date of [...new Set(report.covered.map(j=>j.date))].sort()) {
  const visits = report.covered.filter(j=>j.date===date);
  const f = catalog.cases.find(c=>c.date===date) || { date, trips:[], fixed:[], timeOverrides:{} };
  const facts = portfolio.snapshot({...f,visits:visits.map(j=>({id:j.id,client:j.client.id,
    start:planning.clock(j.assignment.start),end:planning.clock(j.assignment.end),priority:j.priority,finishBy:planning.clock(j.until)}))},catalog);
  facts.earlierProposals={...credits};
  facts.clients=facts.clients.map(c=>({...c,used:c.used+(clientCredits[c.id]||0)}));
  const audit=assessDraft(prepare(facts),visits.map(j=>({visitId:j.id,staffIds:j.assignment.staff})));
  assert.ok(audit.valid,JSON.stringify(audit.issues));
  for (const j of visits) {
    assert.ok(j.assignment.start>=j.from && j.assignment.end<=j.until);
    assert.equal(j.assignment.end-j.assignment.start,j.duration);
    for (const id of j.assignment.staff) credits[id]=(credits[id]||0)+j.duration;
    clientCredits[j.client.id]=(clientCredits[j.client.id]||0)+j.duration*j.client.team;
  }
}
for (const p of report.staff) {
  assert.equal(p.proposed,credits[p.id]||0);
  assert.ok(p.total<=p.max);
  assert.equal(p.deficit,Math.max(0,p.target-p.total));
}
// Une demande hors des quatre scénarios devient planifiable dès que son trajet est renseigné.
const profile=catalog.profiles[0];
const c={...catalog.clients[0],id:'autre',requests:[{date:'2026-12-01',start:'07:00',end:'12:00',minutes:90}]};
const small={clients:[c],profiles:[profile],cases:[]};
assert.equal(buildMonth(small,month).open[0].reason,'unknownTravel');
small.cases.push({date:'2026-12-01',visits:[],fixed:[],timeOverrides:{},trips:[[profile.base,c.id,70]]});
assert.equal(buildMonth(small,month).covered[0].assignment.start,8*60+10);
