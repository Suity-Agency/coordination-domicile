import scenarios from './december-advice.mjs';
import { adjustments, referenceKey, scenarioCatalog } from './coverage-options.mjs';
import { buildMonth } from './monthly-project.mjs';

export function targets(staff) {
  const known=staff.filter(p=>Number.isFinite(p.deficit));
  return {
    goal:known.reduce((s,p)=>s+p.target,0), deficit:known.reduce((s,p)=>s+p.deficit,0),
    room:known.reduce((s,p)=>s+p.remaining,0), met:known.filter(p=>!p.deficit).length,
    count:known.length, complete:known.length===staff.length,
  };
}

export function fillReport(catalog,base) {
  const balances=targets(base.staff);
  const needs=new Map(), clientNeed=new Map();
  for(const j of base.jobs) clientNeed.set(j.client.id,(clientNeed.get(j.client.id)||0)+j.duration*j.client.team);
  let unfunded=0;
  for(const c of catalog.clients) unfunded+=Math.max(0,(clientNeed.get(c.id)||0)-Math.max(0,c.total-c.used));
  for(const j of base.open) {
    const {zone,skill}=j.client, key=zone+'|'+skill;
    const group=needs.get(key)||{zone,skill,count:0,minutes:0};
    group.count++; group.minutes+=j.duration*j.client.team;
    needs.set(key,group);
  }
  const result={balances, unfunded, needs:[...needs.values()].sort((a,b)=>b.minutes-a.minutes),
    capacityGap:balances.complete ? Math.max(0,base.openMinutes-balances.room) : null, variants:[]};
  const pinned=Object.fromEntries(base.covered.map(j=>[j.id,[j.assignment.start,j.assignment.staff]]));
  if(!base.simulation || referenceKey(catalog,pinned)!==scenarios.referenceKey) return result;
  result.maxPlaced=scenarios.maxPlaced;
  const beforeDeficit=base.staff.reduce((s,p)=>s+Math.max(0,p.target-p.booked),0);
  if(scenarios.staffGain===scenarios.staffGainBound) result.minStaffDeficit=beforeDeficit-scenarios.staffGain;
  const originals=new Map(base.jobs.map(j=>[j.id,j]));
  for(const [kind,record] of Object.entries(scenarios.variants)) {
    const trial=scenarioCatalog(catalog,kind);
    trial.monthlySimulation={recipe:1,stamp:record.stamp,upperBound:record.upperBound,assignments:{...pinned,...record.extra}};
    const plan=buildMonth(trial,base.month);
    if(plan.upperBound!==record.upperBound || plan.covered.length!==Object.keys(trial.monthlySimulation.assignments).length) continue;
    const extra=plan.covered.filter(j=>!Object.hasOwn(pinned,j.id)).map(j=>{
      const original=originals.get(j.id), actions=[];
      if(j.assignment.start<original.from) actions.push('Accord du client pour avancer le début de la plage.');
      for(const id of j.assignment.staff) {
        const person=catalog.profiles.find(p=>p.id===id);
        if(!person) { actions.push('Confirmer la mobilisation et les qualifications du renfort.'); continue; }
        if(!person.zones.includes(j.client.zone)) actions.push('Accord de '+id+' pour le secteur de la visite.');
        if(j.client.badge && !person.badges.includes(j.client.badge)) actions.push('Obtenir et vérifier le badge de site de '+id+'.');
        const w=base.simulation.get(j.date).windows.get(id);
        const t=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
        const leg=j.legs.find(l=>l.id===id);
        if(j.assignment.start<t(w.start) || j.assignment.end>t(w.end) ||
          j.assignment.start-leg.inbound<t(w.departureTime)) actions.push('Confirmer avec '+id+' le changement de plage de travail.');
      }
      if(!actions.length) actions.push('Confirmer la tournée réorganisée et les accords du scénario.');
      return {job:j,actions};
    });
    const originalIds=new Set(base.staff.map(p=>p.id));
    result.variants.push({kind,title:adjustments[kind][0],condition:adjustments[kind][1],count:plan.covered.length,
      placed:plan.staff.filter(p=>originalIds.has(p.id) && p.proposed>0).length,
      unplaced:plan.staff.filter(p=>originalIds.has(p.id) && !p.proposed),
      deficit:targets(plan.staff.filter(p=>originalIds.has(p.id))).deficit,extra,open:plan.open.length});
  }
  return result;
}
