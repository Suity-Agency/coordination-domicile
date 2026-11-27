import assert from 'node:assert/strict';
import p from '../portfolio.js';
import solution from '../december-solution.js';
import scenarios from '../december-advice.mjs';
import { buildMonth } from '../monthly-project.mjs';
import { scenarioCatalog } from '../coverage-options.mjs';
import { targets,fillReport } from '../fill-report.mjs';
import { prepare,assessDraft } from '../benchmark/scale-controls.mjs';
import planning from '../planning.js';

const base={clients:p.CLIENTS,profiles:p.PROFILES,cases:p.CASES,monthlySimulation:solution};
const reference=buildMonth(base,solution.month), report=fillReport(base,reference);
assert.equal(report.capacityGap,43405);
assert.equal(report.unfunded,3960);
assert.equal(report.minStaffDeficit,6410);
assert.equal(report.maxPlaced,30);
assert.equal(report.variants.length,8);
assert.equal(targets(reference.staff).met,17);
for (const v of report.variants) {
  const changed=scenarioCatalog(base,v.kind), record=scenarios.variants[v.kind];
  changed.monthlySimulation={...solution,stamp:record.stamp,upperBound:record.upperBound,assignments:{...solution.assignments,...record.extra}};
  const r=buildMonth(changed,solution.month);
  assert.equal(r.upperBound,v.count);
  assert.equal(r.covered.length,reference.covered.length+v.extra.length);
  assert.ok(r.staff.every(p=>p.total<=p.max));
  assert.ok(v.extra.every(e=>e.actions.length && reference.open.some(j=>j.id===e.job.id)));
  const credits={},used={};
  for(const [date,day] of r.simulation) {
    const refDay=reference.simulation.get(date);
    assert.deepEqual(day.fixed,refDay.fixed);
    for(const [id,w] of refDay.windows) assert.equal(day.windows.get(id).status,w.status);
    const dayJobs=r.covered.filter(j=>j.date===date);
    const places=new Set([...changed.profiles.map(p=>p.base),...dayJobs.map(j=>j.client.id),...day.fixed.map(f=>f.place)]);
    const trips=[...places].flatMap(a=>[...places].map(b=>[a,b,day.travel(a,b)]));
    const visits=dayJobs.map(j=>({id:j.id,client:j.client.id,start:planning.clock(j.assignment.start),end:planning.clock(j.assignment.end),finishBy:planning.clock(j.until),priority:j.priority}));
    const facts=p.snapshot({date,visits,fixed:day.fixed,timeOverrides:Object.fromEntries(day.windows),trips},changed);
    facts.earlierProposals={...credits};
    facts.clients=facts.clients.map(c=>({...c,used:c.used+(used[c.id]||0)}));
    const audit=assessDraft(prepare(facts),dayJobs.map(j=>({visitId:j.id,staffIds:j.assignment.staff})));
    assert.ok(audit.valid,JSON.stringify(audit.issues));
    for(const j of dayJobs) {
      if(solution.assignments[j.id]) assert.deepEqual([j.assignment.start,j.assignment.staff],solution.assignments[j.id]);
      assert.ok(j.assignment.start>=j.from && j.assignment.end<=j.until);
      for(const id of j.assignment.staff) credits[id]=(credits[id]||0)+j.duration;
      used[j.client.id]=(used[j.client.id]||0)+j.duration*j.client.team;
    }
  }
}
assert.equal(fillReport(base,buildMonth(base,'2027-01')).variants.length,0);
