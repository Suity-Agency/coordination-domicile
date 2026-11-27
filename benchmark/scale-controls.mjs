import * as planningModule from '../planning.js';
const Planning = planningModule.default || globalThis.Planning;

const minutes = Planning.toMinutes;

export function prepare(data) {
  return {
    ...data,
    clientsById: new Map(data.clients.map((client) => [client.id, client])),
    profilesById: new Map(data.profiles.map((profile) => [profile.id, profile])),
    visitsById: new Map(data.visits.map((visit) => [visit.id, visit])),
    routes: new Map(data.trips.map(([from, to, length]) => [`${from}|${to}`, length])),
  };
}

function eligibility(data, visit, profile) {
  const client = data.clientsById.get(visit.client);
  if (visit.finishBy && visit.end > visit.finishBy) return ['deadline', `La fin à ${visit.end} dépasse l’échéance de ${visit.finishBy}.`];
  if (!profile.zones.includes(client.zone)) return ['zone', `La zone ${client.zone} ne figure pas dans le secteur déclaré.`];
  const credentials = profile.skills.filter((skill) => skill.code === client.skill && skill.verified && (!skill.validTo || skill.validTo >= data.date));
  if (!credentials.length) return ['qualification', `Justificatif valide requis pour ${client.skill}.`];
  if (credentials.every((skill) => skill.months < client.months)) return ['experience', `${client.months} mois d’expérience sont requis pour ${client.skill}.`];
  if (client.badge && !profile.badges.includes(client.badge)) return ['access', `Le badge ${client.badge} est requis.`];
  if (profile.status === 'unknown') return ['unknown_availability', 'La disponibilité reste à confirmer.'];
  if (profile.status !== 'confirmed' || visit.start < profile.start || visit.end > profile.end) return ['availability', 'Le profil ne couvre pas la durée entière.'];
  return null;
}

export function assessDraft(data, assignments) {
  const visits = new Set();
  const totals = new Map();
  const schedules = new Map();
  const issues = [];
  const proposedByStaff = new Map();
  let covered = 0;
  let priority = 0;
  const flag = (code, detail, visitId, staff = null) => issues.push({ code, detail, visitId, staff });

  for (const { visitId, staffIds } of assignments) {
    const visit = data.visitsById.get(visitId);
    if (!visit || visits.has(visitId)) {
      flag('invalid_visit', 'Visite inconnue ou déjà planifiée.', visitId);
      continue;
    }
    const client = data.clientsById.get(visit.client);
    visits.add(visitId);
    if (staffIds.length !== client.team || new Set(staffIds).size !== client.team) {
      flag('team', `${client.team} profils distincts sont requis pour ce créneau.`, visitId);
      continue;
    }

    const visitMinutes = (minutes(visit.end) - minutes(visit.start)) * client.team;
    covered += visitMinutes;
    priority += visit.priority;
    const booked = (totals.get(client.id) || 0) + visitMinutes;
    totals.set(client.id, booked);
    if (booked > client.total - client.used) flag('volume', `${booked} min-intervenant proposées pour ${client.total - client.used} disponibles.`, visitId);

    for (const id of staffIds) {
      const profile = data.profilesById.get(id);
      if (!profile) {
        flag('unknown_profile', 'Profil hors du jeu d’essai.', visitId, id);
        continue;
      }
      const failure = eligibility(data, visit, profile);
      if (failure) flag(...failure, visitId, id);
      const proposed = (proposedByStaff.get(id) || 0) + minutes(visit.end) - minutes(visit.start);
      proposedByStaff.set(id, proposed);
      const balance = Planning.monthBalance(profile, data.date.slice(0, 7), profile.fixedMonthMinutes, (data.earlierProposals?.[id] || 0) + proposed);
      if (!balance) flag('monthly_unknown', 'Contrat horaire ou cumul mensuel à confirmer.', visitId, id);
      else if (balance.remaining < 0) flag('monthly_cap', `Plafond mensuel dépassé de ${-balance.remaining} min pour ${id}.`, visitId, id);
      if (!schedules.has(id)) schedules.set(id, data.fixed.filter((item) => item.staff === id));
      schedules.get(id).push({ visitId, place: visit.client, start: visit.start, end: visit.end });
    }
  }

  for (const [id, schedule] of schedules) {
    const profile = data.profilesById.get(id);
    schedule.sort((a, b) => a.start.localeCompare(b.start));
    let last = { place: profile.departurePlace, end: profile.departureTime };
    for (const appointment of schedule) {
      const visitId = appointment.visitId || last.visitId;
      if (visitId) {
        const gap = minutes(appointment.start) - minutes(last.end);
        const trip = last.place === appointment.place ? 0 : data.routes.get(`${last.place}|${appointment.place}`);
        if (gap < 0 && (appointment !== schedule[0])) flag('overlap', `Chevauchement de ${-gap} min avec le créneau précédent.`, visitId, id);
        else if (trip === undefined) flag('unknown_travel', `Trajet ${last.place} → ${appointment.place} à confirmer.`, visitId, id);
        else if (gap < trip) flag('travel', `Trajet ${last.place} → ${appointment.place} : ${gap} min disponibles, ${trip} min nécessaires.`, visitId, id);
      }
      if (last.end <= appointment.end) last = appointment;
    }
  }

  return { valid: issues.length === 0, covered, priority, issues };
}

function teams(people, size, from = 0, selected = []) {
  if (!size) return [selected];
  return people.slice(from).flatMap((person, index) => teams(people, size - 1, from + index + 1, [...selected, person.id]));
}

export function solve(data) {
  const available = data.visits.map((visit) => ({
    visitId: visit.id,
    teams: teams(data.profiles.filter((profile) => !eligibility(data, visit, profile)), data.clientsById.get(visit.client).team),
  }));
  let best = { assignments: [], covered: 0, priority: 0 };

  function compare(index, assignments) {
    if (index === available.length) {
      const { valid, covered, priority } = assessDraft(data, assignments);
      if (valid && (covered > best.covered || (covered === best.covered && priority > best.priority))) best = { assignments, covered, priority };
      return;
    }
    const { visitId, teams: choices } = available[index];
    compare(index + 1, assignments);
    for (const staffIds of choices) compare(index + 1, [...assignments, { visitId, staffIds }]);
  }

  compare(0, []);
  return best;
}

// Chaque journée reçoit les heures déjà retenues aux dates précédentes du projet.
export function projectMonth(catalog, month, snapshot) {
  const staff = {};
  const clients = {};
  const days = [];
  const fixtures = catalog.cases.filter(f => f.date.slice(0, 7) === month).sort((a,b) => a.date.localeCompare(b.date));
  for (const fixture of fixtures) {
    const facts = snapshot(fixture, catalog);
    facts.earlierProposals = { ...staff };
    facts.clients = facts.clients.map(c => ({ ...c, used: c.used + (clients[c.id] || 0) }));
    const data = prepare(facts);
    const draft = solve(data);
    for (const { visitId, staffIds } of draft.assignments) {
      const visit = data.visitsById.get(visitId);
      const duration = minutes(visit.end) - minutes(visit.start);
      for (const id of staffIds) staff[id] = (staff[id] || 0) + duration;
      clients[visit.client] = (clients[visit.client] || 0) + duration * staffIds.length;
    }
    days.push({ fixture, facts, draft });
  }
  return { staff, days };
}
