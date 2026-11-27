import Planning from '../planning.js';

const DATES = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29'];
const INTERVENANTS = ['INT-007', 'INT-012', 'INT-019'];
const CAPACITY = { reference: 600, absence: 600, qualification: 360, distance: 480 };
const SOLDE = 600;
const REASONS = {
  qualification_invalid: ['R-QUALIFICATION', 'Qualification requise sans justificatif valide'],
  absence: ['R-DISPONIBILITE', 'Absence confirmée'],
  overlap: ['R-CHEVAUCHEMENT', 'Chevauchement avec une intervention affectée'],
  travel_insufficient: ['R-TRAJET', 'Trajet trop long entre deux visites'],
  travel_unknown: ['R-INCONNU', 'Durée du trajet depuis le départ à confirmer'],
  availability_unknown: ['R-INCONNU', 'Disponibilité à confirmer'],
};

function expected(scenario, date, id) {
  if (scenario === 'qualification') {
    if (id !== 'INT-019') return ['excluded', 'qualification_invalid'];
    if (date === '2026-12-22') return ['needs_confirmation', 'travel_unknown'];
    if (date === '2026-12-29') return ['needs_confirmation', 'availability_unknown'];
    return ['compatible', 'compatible'];
  }
  if (id === 'INT-019') return ['excluded', 'qualification_invalid'];
  if (scenario === 'absence' && date === '2026-12-08' && id === 'INT-007') return ['excluded', 'absence'];
  if (scenario === 'distance' && date === '2026-12-15') return ['excluded', id === 'INT-007' ? 'travel_insufficient' : 'overlap'];
  return ['compatible', 'compatible'];
}

function verifySlot(data, date, slot) {
  const person = data.profiles.find(({ id }) => id === slot.id);
  const localTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!person || !DATES.includes(date) || !localTime.test(slot.start) || !localTime.test(slot.end)) return null;
  const start = Planning.toMinutes(slot.start);
  const end = Planning.toMinutes(slot.end);
  if (start < data.request.start || end > data.request.end || end - start !== data.request.duration) return null;
  const result = Planning.assess({ ...data.request, start, end }, person, date, data);
  return result.qualification ? result : null;
}

function matchesLeg(observed, from, to, available, required) {
  return observed?.from === from && observed.to === to && observed.available_minutes === available && observed.required_minutes === required;
}

export function grade(scenario, data, answer, sources) {
  const issues = [];
  const add = (kind, rule, message, date = null, person = null) => issues.push({ kind, rule, message, date, person });
  const byDate = new Map();
  const byCandidate = new Map();
  const usedSources = new Set(sources.map((source) => source.id));
  let correctDecisions = 0;

  if (answer.timezone !== Planning.TIMEZONE) add('error', 'R-CALENDRIER', `Fuseau attendu : ${Planning.TIMEZONE}. Astra : ${answer.timezone}.`);

  for (const rule of ['R-CALENDRIER', 'R-VOLUME', 'R-PLAFOND-SALARIE', 'R-QUALIFICATION', 'R-DISPONIBILITE', 'R-CHEVAUCHEMENT', 'R-DEPART', 'R-TRAJET', 'R-INCONNU']) {
    if (!usedSources.has(rule)) add('retrieval', rule, 'Règle absente des passages transmis par le RAG.');
  }
  for (const row of answer.dates) {
    if (!DATES.includes(row.date) || byDate.has(row.date)) {
      add('error', 'R-CALENDRIER', 'Date en double ou hors de la récurrence.', row.date);
      continue;
    }
    byDate.set(row.date, row);
  }

  for (const date of DATES) {
    const row = byDate.get(date);
    if (!row) add('omission', 'R-CALENDRIER', 'Date de la récurrence absente.', date);
    const candidates = new Map();
    byCandidate.set(date, candidates);
    for (const candidate of row?.candidates || []) {
      if (!INTERVENANTS.includes(candidate.id) || candidates.has(candidate.id)) {
        add('error', 'R-CALENDRIER', 'Profil inconnu ou en double.', date, candidate.id);
      } else {
        candidates.set(candidate.id, candidate);
      }
    }

    for (const id of INTERVENANTS) {
      const [verdict, reason] = expected(scenario, date, id);
      const [rule, label] = REASONS[reason] || ['R-CALENDRIER', 'Option compatible'];
      const candidate = candidates.get(id);
      if (!candidate) {
        if (row) add('omission', rule, `Profil non évalué. Attendu : ${label}.`, date, id);
        continue;
      }
      const quoted = candidate.sources.some((source) => usedSources.has(source));
      if (!quoted || candidate.sources.some((source) => !usedSources.has(source))) add('evidence', 'RAG', 'Source absente ou non retrouvée dans les passages transmis.', date, id);

      if (candidate.verdict !== verdict) {
        const kind = candidate.verdict === 'compatible' ? 'invalid_option' : verdict === 'compatible' ? 'missed_option' : 'error';
        add(kind, rule, `Attendu : ${label}. Motif d’Astra : ${candidate.explanation}`, date, id);
        continue;
      }

      if (verdict !== 'compatible') {
        if (candidate.reason !== reason) add('evidence', rule, `Verdict correct, motif attendu : ${label}. Motif d’Astra : ${candidate.explanation}`, date, id);
        if (reason === 'travel_insufficient' && !matchesLeg(candidate.after, 'L-024', 'L-047', 30, 35)) {
          add('evidence', 'R-TRAJET', 'Justification attendue au meilleur créneau : 30 min disponibles pour un trajet de 35 min.', date, id);
        }
        if (reason === 'travel_unknown' && (candidate.before?.from !== 'DEP-019' || candidate.before.to !== 'L-024' || candidate.before.required_minutes !== null)) {
          add('evidence', 'R-DEPART', 'Le trajet DEP-019 → L-024 doit rester inconnu.', date, id);
        }
        correctDecisions += 1;
        continue;
      }

      const slot = verifySlot(data, date, candidate);
      if (!slot) {
        add('invalid_option', 'R-CALENDRIER', `Créneau annoncé compatible mais refusé par le contrôle déterministe : ${candidate.start}–${candidate.end}.`, date, id);
        continue;
      }
      correctDecisions += 1;
      const day = data.availability.find((item) => item.date === date && item.id === id);
      if (candidate.qualification_code !== slot.qualification) add('evidence', 'R-QUALIFICATION', 'Code de qualification vérifiée absent ou incorrect.', date, id);
      if (candidate.availability_start !== Planning.clock(day.start) || candidate.availability_end !== Planning.clock(day.end)) {
        add('evidence', 'R-DISPONIBILITE', `Fenêtre de disponibilité attendue : ${Planning.clock(day.start)}–${Planning.clock(day.end)}.`, date, id);
      }
      if (!matchesLeg(candidate.before, slot.inbound.place, data.request.place, slot.inbound.minutes + slot.inbound.margin, slot.inbound.minutes)) {
        add('evidence', slot.inbound.kind === 'Point de départ' ? 'R-DEPART' : 'R-TRAJET', `Trajet entrant à justifier depuis ${slot.inbound.place} : ${slot.inbound.minutes} min nécessaires, ${slot.inbound.minutes + slot.inbound.margin} min disponibles.`, date, id);
      }
      const after = slot.outbound;
      if (after ? !matchesLeg(candidate.after, data.request.place, after.place, after.minutes + after.margin, after.minutes) : candidate.after !== null) {
        add('evidence', 'R-TRAJET', after ? `Trajet sortant à justifier vers ${after.place} : ${after.minutes} min nécessaires, ${after.minutes + after.margin} min disponibles.` : 'Aucune visite suivante dans les données de cette date.', date, id);
      }
    }
  }

  const coveredDates = new Set();
  const projectMinutes = new Map();
  for (const selected of answer.project) {
    const candidate = byCandidate.get(selected.date)?.get(selected.id);
    if (coveredDates.has(selected.date)) {
      add('invalid_assignment', 'R-CHEVAUCHEMENT', 'Plusieurs affectations sur une même date pour cette demande.', selected.date, selected.id);
      continue;
    }
    if (!verifySlot(data, selected.date, selected) || candidate?.verdict !== 'compatible' || candidate.start !== selected.start || candidate.end !== selected.end) {
      const [, reason] = expected(scenario, selected.date, selected.id);
      const [rule, explanation] = REASONS[reason] || ['R-CALENDRIER', 'Créneau estimé incompatible ou différent de l’option déclarée compatible'];
      add('invalid_assignment', rule, explanation, selected.date, selected.id);
      continue;
    }
    const person = data.profiles.find(p => p.id === selected.id);
    const proposed = (projectMinutes.get(person.id) || 0) + data.request.duration;
    const balance = Planning.monthBalance(person, data.request.month, Planning.monthlyMinutes(data.assignments, person.id, data.request.month), proposed);
    if (!balance || balance.remaining < 0) {
      add('invalid_assignment', 'R-PLAFOND-SALARIE', 'Le contrat horaire ne permet pas cette affectation supplémentaire.', selected.date, person.id);
      continue;
    }
    projectMinutes.set(person.id, proposed);
    coveredDates.add(selected.date);
  }
  const covered = coveredDates.size * data.request.duration;
  if (answer.balance.before !== SOLDE) add('error', 'R-VOLUME', `Solde initial attendu : ${SOLDE} min. Astra : ${answer.balance.before} min.`);
  if (answer.balance.covered !== covered || answer.balance.remaining !== SOLDE - covered) add('error', 'R-VOLUME', `Le projet vérifié couvre ${covered} min et laisse ${SOLDE - covered} min. Le bilan d’Astra annonce ${answer.balance.covered} et ${answer.balance.remaining} min.`);
  if (covered !== CAPACITY[scenario]) add('error', 'R-VOLUME', `Couverture réalisable de référence : ${CAPACITY[scenario]} min. Affectations valides retenues : ${covered} min.`);

  return { correctDecisions, decisionCount: DATES.length * INTERVENANTS.length, expectedCovered: CAPACITY[scenario], covered, issues };
}
