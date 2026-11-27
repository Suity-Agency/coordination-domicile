import assert from 'node:assert/strict';
import p from '../portfolio.js';
import planning from '../planning.js';
import solution from '../december-solution.js';
import { buildMonth } from '../monthly-project.mjs';
import { prepare, assessDraft } from '../benchmark/scale-controls.mjs';

const catalog={clients:p.CLIENTS,profiles:p.PROFILES,cases:p.CASES,monthlySimulation:solution};
const r=buildMonth(catalog,'2026-12'), earlier={}, used={}, booked={};
assert.equal(r.jobs.length,656);
assert.equal(r.simulation.size,31);
assert.equal(r.covered.length,r.upperBound);
assert.equal(r.covered.length,Object.keys(solution.assignments).length);
assert.equal(new Set(r.covered.map(j=>j.date)).size,solution.daysCovered);
assert.ok(r.open.every(j=>!['unknownAvailability','unknownTravel'].includes(j.reason)));
const places=[...p.CLIENTS.map(c=>c.id), ...p.PROFILES.map(p=>p.base),'LOC-PORT','LOC-DOCK'];
for (const [date,day] of r.simulation) {
  assert.equal(day.windows.size,40);
  for(const a of places) for(const b of places) {
    const t=day.travel(a,b);
    assert.ok(Number.isSafeInteger(t) && (a===b?t===0:t>0));
  }
  for(const v of day.fixed.filter(v=>v.fromMonthlyTotal)) {
    booked[v.staff]=(booked[v.staff]||0)+planning.toMinutes(v.end)-planning.toMinutes(v.start);
    const w=day.windows.get(v.staff);
    assert.ok(w.status!=='confirmed' || v.end<=w.start || v.start>=w.end);
  }
  const selected=r.covered.filter(j=>j.date===date);
  const visits=selected.map(j=>({id:j.id,client:j.client.id,start:planning.clock(j.assignment.start),
    end:planning.clock(j.assignment.end),finishBy:planning.clock(j.until),priority:j.priority}));
  const ids=new Set([...selected.map(j=>j.client.id),...p.PROFILES.map(p=>p.base),...day.fixed.map(v=>v.place)]);
  const trips=[...ids].flatMap(a=>[...ids].map(b=>[a,b,day.travel(a,b)]));
  const facts=p.snapshot({date,visits,trips,fixed:day.fixed,timeOverrides:Object.fromEntries(day.windows)},catalog);
  facts.earlierProposals={...earlier};
  facts.clients=facts.clients.map(c=>({...c,used:c.used+(used[c.id]||0)}));
  const audit=assessDraft(prepare(facts),selected.map(j=>({visitId:j.id,staffIds:j.assignment.staff})));
  assert.ok(audit.valid, JSON.stringify(audit.issues));
  for(const j of selected) {
    assert.ok(j.assignment.start>=j.from && j.assignment.end<=j.until);
    assert.equal(j.assignment.end-j.assignment.start,j.duration);
    assert.ok(j.legs.every(l=>l.inMargin>=0 && (l.outMargin===null||l.outMargin>=0)));
    used[j.client.id]=(used[j.client.id]||0)+j.duration*j.client.team;
    for(const id of j.assignment.staff) earlier[id]=(earlier[id]||0)+j.duration;
  }
}
for(const s of r.staff) {
  assert.equal(booked[s.id],p.PROFILES.find(p=>p.id===s.id).monthlyContracts['2026-12'].otherBooked);
  assert.equal(s.proposed,earlier[s.id]||0);
  assert.ok(s.total<=s.max);
}
console.log(JSON.stringify({visits:r.covered.length,open:r.open.length,days:solution.daysCovered,
  covered:r.coveredMinutes,uncovered:r.openMinutes,deficit:r.staff.reduce((s,v)=>s+v.deficit,0),
  room:r.staff.reduce((s,v)=>s+v.remaining,0),reasons:r.open.reduce((m,j)=>(m[j.reason]=(m[j.reason]||0)+1,m),{})}));
