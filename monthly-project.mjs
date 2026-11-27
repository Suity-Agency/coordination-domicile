import * as planningModule from './planning.js';
import * as portfolioModule from './portfolio.js';
import { decemberInputs, inputStamp } from './december-inputs.mjs';
const planning = planningModule.default || globalThis.Planning;
const portfolio = portfolioModule.default || globalThis.Portfolio;
const minute = planning.toMinutes;

export const causes = {
  client: ['Solde client insuffisant', 'Faire arbitrer le volume du contrat client.'],
  deadline: ['Échéance incompatible', 'Soumettre une autre plage au client.'],
  zone: ['Secteur non couvert', 'Rechercher un intervenant sur ce secteur.'],
  skill: ['Qualification ou expérience', 'Rechercher un profil avec le justificatif et l’expérience requis.'],
  badge: ['Accès au site', 'Vérifier les habilitations de l’équipe.'],
  availability: ['Disponibilité insuffisante', 'Proposer un autre jour ou une autre plage.'],
  unknownAvailability: ['Disponibilité à confirmer', 'Confirmer la présence de l’intervenant.'],
  contract: ['Contrat salarié à confirmer', 'Vérifier le plafond et les heures déjà engagées.'],
  cap: ['Plafond salarié', 'Chercher un relais disposant encore d’heures.'],
  conflict: ['Créneau occupé', 'Décaler la visite ou rechercher un relais.'],
  travel: ['Trajet trop long', 'Élargir la plage ou modifier la tournée.'],
  unknownTravel: ['Trajet à confirmer', 'Renseigner le trajet entre les deux lieux indiqués.'],
  team: ['Équipe incomplète', 'Chercher un binôme habilité sur le même créneau.'],
};

function dailyContext(catalog, date, simulation) {
  const fixtures = catalog.cases.filter(f => f.date === date);
  const day = { date, visits: [], fixed: fixtures.flatMap(f => f.fixed), trips: fixtures.flatMap(f => f.trips),
    timeOverrides: Object.assign({}, ...fixtures.map(f => f.timeOverrides)) };
  const facts = portfolio.snapshot(day, catalog);
  const routes = new Map(day.trips.map(([from, to, duration]) => [from+'|'+to, duration]));
  if (simulation) {
    for (const p of facts.profiles) Object.assign(p,simulation.windows.get(p.id));
  }
  const tours = new Map(facts.profiles.map(p => [p.id, (simulation?.fixed || day.fixed).filter(v => v.staff === p.id)
    .map(v => ({ place: v.place, start: minute(v.start), end: minute(v.end) })).sort((a,b) => a.start-b.start)]));
  const travel = simulation?.travel || ((a,b) => routes.get(a+'|'+b));
  return { profiles: facts.profiles, travel, tours };
}

// Une insertion conserve la liaison avec chacune des deux visites voisines.
function intervals(job, p, day, staff) {
  const c = job.client;
  const fail = (code, detail = '') => ({ code, detail, slots: [] });
  if (!p.zones.includes(c.zone)) return fail('zone');
  if (!p.skills.some(s => s.code === c.skill && s.verified && s.months >= c.months && (!s.validTo || s.validTo >= job.date))) return fail('skill');
  if (c.badge && !p.badges.includes(c.badge)) return fail('badge');
  if (p.status === 'unknown') return fail('unknownAvailability', p.id);
  const start = Math.max(job.from, minute(p.start));
  const lastStart = Math.min(job.until, minute(p.end)) - job.duration;
  if (p.status !== 'confirmed' || start > lastStart) return fail('availability');
  if (!staff.balance) return fail('contract', p.id);
  if (staff.balance.remaining - staff.proposed < job.duration) return fail('cap', p.id);
  const tour = day.tours.get(p.id);
  const slots = [];
  let reason = fail('conflict');
  const trip = (from,to) => from === to ? 0 : day.travel(from,to);
  for (let i=0; i<=tour.length; i++) {
    const before = i ? tour[i-1] : { place: p.departurePlace, end: minute(p.departureTime) };
    const after = tour[i];
    const lo = Math.max(start, before.end);
    const hi = Math.min(lastStart, after ? after.start-job.duration : lastStart);
    if (lo > hi) continue;
    const inbound = trip(before.place,c.id);
    const outbound = after ? trip(c.id,after.place) : 0;
    const known = n => Number.isFinite(n) && n >= 0;
    const first = Math.max(lo, Math.max(before.end,minute(p.departureTime)) + (known(inbound) ? inbound : 0));
    const last = Math.min(hi, after ? after.start - job.duration - (known(outbound) ? outbound : 0) : hi);
    if (first > last) {
      if (reason.code === 'conflict') reason = fail('travel', p.id);
    } else if (!known(inbound) || !known(outbound)) {
      const link = !known(inbound) ? before.place+' → '+c.id : c.id+' → '+after.place;
      reason = fail('unknownTravel', p.id+' · '+link);
    } else slots.push([first,last]);
  }
  return slots.length ? { slots, person: p.id, deficit: staff.balance.target-staff.balance.booked-staff.proposed } : reason;
}

function propose(job, day, ledger, clientMinutes) {
  const c = job.client;
  if (job.from + job.duration > job.until) return { code: 'deadline' };
  if (clientMinutes.get(c.id) < job.duration*c.team) return { code: 'client' };
  const candidates = day.profiles.map(p => intervals(job,p,day,ledger.get(p.id)));
  const possible = candidates.filter(v => v.slots.length).sort((a,b) => b.deficit-a.deficit || a.person.localeCompare(b.person));
  const starts = [...new Set(possible.flatMap(p => p.slots.map(slot => slot[0])))].sort((a,b) => a-b);
  for (const start of starts) {
    const team = possible.filter(p => p.slots.some(([lo,hi]) => lo <= start && start <= hi)).slice(0,c.team);
    if (team.length === c.team) return { start, end: start+job.duration, staff: team.map(p => p.person) };
  }
  if (possible.length) return { code: 'team', detail: possible.map(p => p.person).join(', ') };
  // Le motif affiché correspond au profil qui s’approche le plus d’une affectation.
  const reason = ['unknownTravel','travel','conflict','contract','cap','unknownAvailability','availability','badge','skill','zone']
    .map(code => candidates.find(v => v.code === code)).find(Boolean);
  return { code: reason?.code || 'availability', detail: reason?.detail || '' };
}

export function buildMonth(catalog, month) {
  const ledger = new Map(catalog.profiles.map(p => [p.id, { id:p.id, name:p.name, proposed:0,
    balance: planning.monthBalance(p,month,portfolio.fixedMonthMinutes(catalog.cases,p.id,month)) }]));
  const clientMinutes = new Map(catalog.clients.map(c => [c.id,c.total-c.used]));
  const seedVisits = catalog.cases.flatMap(f => f.visits.map(v => ({...v,date:f.date})));
  const jobs = catalog.clients.flatMap(client => client.requests.flatMap((r,index) => {
    if (r.date.slice(0,7) !== month) return [];
    const seed = seedVisits.find(v => v.client===client.id && v.date===r.date && v.start===r.start && v.end===r.end);
    return [{ id:client.id+'-'+(index+1), client, date:r.date, from:minute(r.start), endWindow:minute(r.end),
      until:minute(r.finishBy && r.finishBy<r.end ? r.finishBy : r.end), duration:r.minutes, priority:seed?.priority || 0 }];
  })).sort((a,b) => a.date.localeCompare(b.date) || b.priority-a.priority || a.until-b.until || a.id.localeCompare(b.id));
  const simulation = month==='2026-12' && catalog.monthlySimulation?.recipe===1 ? decemberInputs(catalog) : null;
  const solution = simulation && catalog.monthlySimulation.stamp===inputStamp(catalog) ? catalog.monthlySimulation : null;
  const days = new Map([...new Set(jobs.map(v => v.date))].map(date => [date,dailyContext(catalog,date,simulation?.get(date))]));
  function retain(job,result) {
    job.assignment = result;
    delete job.reason;
    delete job.detail;
    clientMinutes.set(job.client.id,clientMinutes.get(job.client.id)-job.duration*job.client.team);
    for (const id of result.staff) {
      ledger.get(id).proposed += job.duration;
      const tour=days.get(job.date).tours.get(id);
      tour.push({ job:job.id,place:job.client.id,start:result.start,end:result.end });
      tour.sort((a,b) => a.start-b.start);
    }
  }
  if (solution) {
    for (const job of jobs) {
      const record=solution.assignments[job.id];
      if (!record) continue;
      if (!Number.isInteger(record[0]) || !Array.isArray(record[1]) || record[1].some(id=>!ledger.has(id))) {
        return buildMonth({...catalog,monthlySimulation:{recipe:1}},month);
      }
      retain(job,{start:record[0],end:record[0]+job.duration,staff:record[1]});
    }
    // Vérification sur la tournée finale, y compris les heures déjà réservées.
    const valid=jobs.every(j=>{
      if(!j.assignment) return true;
      const {start,end,staff}=j.assignment, day=days.get(j.date);
      if(staff.length!==j.client.team || new Set(staff).size!==staff.length || start<j.from || end>j.until || clientMinutes.get(j.client.id)<0) return false;
      return staff.every(id=>{
        const p=day.profiles.find(p=>p.id===id), account=ledger.get(id);
        if(!account.balance || account.proposed>account.balance.remaining || p.status!=='confirmed' ||
          start<minute(p.start) || end>minute(p.end) || !p.zones.includes(j.client.zone) ||
          (j.client.badge && !p.badges.includes(j.client.badge)) ||
          !p.skills.some(s=>s.code===j.client.skill && s.verified && s.months>=j.client.months && (!s.validTo || s.validTo>=j.date))) return false;
        const tour=day.tours.get(id), i=tour.findIndex(v=>v.job===j.id);
        const before=tour[i-1] || {place:p.departurePlace,end:minute(p.departureTime)}, after=tour[i+1];
        return start-Math.max(before.end,minute(p.departureTime))>=day.travel(before.place,j.client.id) &&
          (!after || after.start-end>=day.travel(j.client.id,after.place));
      });
    });
    if(!valid) return buildMonth({...catalog,monthlySimulation:{recipe:1}},month);
  }
  // Une insertion peut aussi rendre un trajet possible pour une visite initialement ouverte.
  let additions;
  do {
    additions = 0;
    for (const job of jobs) {
      if (job.assignment) continue;
      const day = days.get(job.date);
      const result = propose(job,day,ledger,clientMinutes);
      if (!result.staff) { job.reason=result.code; job.detail=result.detail; continue; }
      retain(job,result);
      additions++;
    }
  } while (additions);
  const staff = [...ledger.values()].map(({ id,name,balance,proposed }) => ({ id,name,proposed,
    ...(balance && { target:balance.target,max:balance.max,booked:balance.booked,total:balance.booked+proposed,
      remaining:balance.remaining-proposed,deficit:Math.max(0,balance.target-balance.booked-proposed) }) }));
  const covered = jobs.filter(j => j.assignment);
  if (simulation) for (const j of covered) {
    const day=days.get(j.date);
    j.legs=j.assignment.staff.map(id=>{
      const tour=day.tours.get(id), pos=tour.findIndex(v=>v.job===j.id);
      const profile=day.profiles.find(p=>p.id===id);
      const before=tour[pos-1] || {place:profile.departurePlace,end:minute(profile.departureTime)};
      const next=tour[pos+1];
      return {id,from:before.place,inbound:day.travel(before.place,j.client.id),
        inMargin:j.assignment.start-Math.max(before.end,minute(profile.departureTime))-day.travel(before.place,j.client.id),
        next:next?.place,outbound:next ? day.travel(j.client.id,next.place) : null,
        outMargin:next ? next.start-j.assignment.end-day.travel(j.client.id,next.place) : null};
    });
  }
  const open = jobs.filter(j => !j.assignment);
  for (const person of staff.filter(s=>s.deficit>0)) {
    const blockers={};
    let inZone=0, withSkill=0;
    for(const j of open) {
      const day=days.get(j.date), p=day.profiles.find(p=>p.id===person.id);
      if(!p.zones.includes(j.client.zone)) continue;
      inZone++;
      const check=intervals(j,p,day,ledger.get(p.id));
      if(check.code==='skill') continue;
      withSkill++;
      const reason=j.from+j.duration>j.until ? 'deadline' :
        clientMinutes.get(j.client.id)<j.client.team*j.duration ? 'client' : check.code || 'team';
      blockers[reason]=(blockers[reason]||0)+1;
    }
    person.openReview={inZone,withSkill,blockers};
  }
  const volume = list => list.reduce((s,j) => s+j.duration*j.client.team,0);
  return { month, jobs, staff, covered, open, simulation, upperBound:solution?.upperBound,
    demand:volume(jobs), coveredMinutes:volume(covered), openMinutes:volume(open) };
}
