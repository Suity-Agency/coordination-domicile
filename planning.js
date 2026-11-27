(function (root) {
  const DEMO_MONTH = '2026-12';
  const TIMEZONE = 'America/Guadeloupe';
  const QUALIFICATIONS = {
    entretien: 'Entretien du domicile',
    diplome: 'Auxiliaire de vie diplômée',
    linge: 'Entretien du linge',
    courses: 'Accompagnement aux courses',
    repas: 'Préparation de repas simples',
  };

  const SCENARIOS = [
    { id: 'reference', title: 'Demande initiale', description: 'Deux heures de ménage tous les mardis matin, avec trois profils fictifs.' },
    { id: 'absence', title: 'Indisponibilité un mardi', description: 'INT-007 est indisponible le mardi 8 décembre. Cherchez qui peut prendre le relais.' },
    { id: 'qualification', title: 'Diplôme requis', description: 'Le contrat exige une auxiliaire de vie diplômée. Vérifiez les justificatifs et les informations manquantes.' },
    { id: 'distance', title: 'Deux visites trop éloignées', description: 'Le 15 décembre, INT-007 a deux visites sans chevauchement. Le trajet de retour laisse-t-il assez de temps ?' },
  ];

  const DATA_TABLES = [
    ['Contrats horaires des intervenants', 'mois, code_intervenant, objectif_min, plafond_min, minutes_deja_comptees_hors_interventions_detaillees', '2026-12, INT-007, 4800, 4800, 4260'],
    ['Prestations et contrat', 'date_extraction, code_demande, code_client, code_lieu, commune, mois, jour_recurrent, debut_accepte, fin_acceptee, duree_min, volume_contrat_min, volume_deja_servi_ou_reserve_min, qualification_requise, fuseau', '2026-11-27, DEM-001, C-024, L-024, Baie-Mahault, 2026-12, mardi, 08:30, 11:00, 120, 720, 120, entretien, America/Guadeloupe'],
    ['Disponibilités', 'date_extraction, code_intervenant, date, debut, fin, statut, code_lieu_depart, heure_depart, fuseau', '2026-11-27, INT-007, 2026-12-01, 08:00, 11:30, disponible, DEP-007, 07:55, America/Guadeloupe'],
    ['Qualifications', 'date_extraction, code_intervenant, code_qualification, statut_verification, valide_du, valide_jusqu_au', '2026-11-27, INT-019, diplome, verifie, 2025-01-01, 2027-01-01'],
    ['Interventions déjà affectées', 'date_extraction, code_intervention, code_intervenant, date, debut, fin, code_lieu, commune, fuseau', '2026-11-27, VIS-012, INT-012, 2026-12-01, 08:00, 08:40, L-012, Les Abymes, America/Guadeloupe'],
    ['Temps de trajet', 'date_extraction, date, code_lieu_origine, code_lieu_destination, duree_min, source', '2026-11-27, 2026-12-01, DEP-007, L-024, 20, estimation fictive'],
  ];

  const toMinutes = (value) => {
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  };
  const clock = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

  function monthDates(month, weekday = 2) {
    const [year, monthNumber] = month.split('-').map(Number);
    const date = new Date(Date.UTC(year, monthNumber - 1, 1));
    const dates = [];
    while (date.getUTCMonth() === monthNumber - 1) {
      if (date.getUTCDay() === weekday) dates.push(date.toISOString().slice(0, 10));
      date.setUTCDate(date.getUTCDate() + 1);
    }
    return dates;
  }

  function demo(id) {
    const dates = monthDates(DEMO_MONTH);
    const request = {
      id: 'DEM-001', client: 'C-024', place: 'L-024', commune: 'Baie-Mahault', month: DEMO_MONTH,
      weekday: 2, duration: 120, start: 510, end: 660, contract: 720, consumed: 120,
      qualification: id === 'qualification' ? 'diplome' : 'entretien',
    };
    const profiles = [
      { id: 'INT-007', firstName: 'Noémie', lastName: 'Alméris', tone: 'violet', qualifications: [
        { code: 'entretien', verified: true, from: '2025-01-01' }, { code: 'linge', verified: true, from: '2025-01-01' },
      ], departure: 'DEP-007', departureTime: 475, start: 480, end: 690 },
      { id: 'INT-012', firstName: 'David', lastName: 'Zénoria', tone: 'blue', qualifications: [
        { code: 'entretien', verified: true, from: '2025-01-01' }, { code: 'courses', verified: true, from: '2025-01-01' },
      ], departure: 'DEP-012', departureTime: 445, start: 480, end: 690 },
      { id: 'INT-019', firstName: 'Lina', lastName: 'Valciane', tone: 'peach', qualifications: [
        { code: 'diplome', verified: true, from: '2025-01-01', until: '2027-01-01' }, { code: 'repas', verified: true, from: '2025-01-01' },
      ], departure: 'DEP-019', departureTime: 495, start: 510, end: 660 },
    ];
    const availability = profiles.flatMap((profile) => dates.map((date) => ({
      id: profile.id, date, start: profile.start, end: profile.end,
      status: id === 'absence' && date.endsWith('08') && profile.id === 'INT-007'
        ? 'absent'
        : id === 'qualification' && date.endsWith('29') && profile.id === 'INT-019' ? 'unknown' : 'available',
      departure: profile.departure, departureTime: profile.departureTime,
    })));
    const assignments = dates.flatMap((date) => [
      { id: 'INT-012', date, start: 480, end: 520, place: 'L-012', commune: 'Les Abymes' },
      { id: 'INT-012', date, start: id === 'distance' && date.endsWith('15') ? 550 : 690, end: id === 'distance' && date.endsWith('15') ? 660 : 750, place: 'L-032', commune: 'Petit-Bourg' },
      { id: 'INT-007', date, start: id === 'distance' && date.endsWith('15') ? 660 : 685, end: 745, place: 'L-047', commune: 'Baie-Mahault' },
      ...(id === 'distance' && date.endsWith('15') ? [{ id: 'INT-007', date, start: 450, end: 490, place: 'L-051', commune: 'Lamentin' }] : []),
    ]);
    const contracts = [[4800, 4800, 4260], [5400, 5760, 4500], [4200, 4320, 3720]];
    profiles.forEach((person, i) => {
      const [target, max, otherBooked] = contracts[i];
      person.monthlyContracts = { [DEMO_MONTH]: { target, max, otherBooked } };
    });
    const trips = new Map();
    for (const date of dates) {
      trips.set(`${date}|DEP-007|L-024`, 20);
      trips.set(`${date}|L-051|L-024`, 20);
      trips.set(`${date}|L-024|L-047`, id === 'distance' && date.endsWith('15') ? 35 : 15);
      trips.set(`${date}|L-012|L-024`, 20);
      trips.set(`${date}|L-024|L-032`, 25);
      if (!date.endsWith('22')) trips.set(`${date}|DEP-019|L-024`, 15);
    }
    return { request, profiles, availability, assignments, trips };
  }

  function monthBalance(profile, month, fixed, proposed = 0) {
    const contract = profile.monthlyContracts?.[month];
    if (!contract || ![contract.target, contract.max, contract.otherBooked, fixed, proposed].every(n => Number.isSafeInteger(n) && n >= 0) || contract.target > contract.max) return null;
    const booked = contract.otherBooked + fixed;
    const total = booked + proposed;
    return { target: contract.target, max: contract.max, booked, proposed, total, remaining: contract.max - total };
  }

  function monthlyMinutes(entries, id, month) {
    return entries.reduce((sum, v) => v.id === id && v.date.slice(0, 7) === month ? sum + v.end - v.start : sum, 0);
  }

  function assess(request, profile, date, data, drafts = []) {
    const reject = (code, reason, extra = {}) => ({ id: profile.id, code, reason, ...extra });
    const proof = profile.qualifications.find(({ code, verified, from, until }) =>
      code === request.qualification && verified && (!from || from <= date) && (!until || date <= until));
    if (!proof) return reject('qualification_invalid', 'Qualification requise sans justificatif valide.');

    const day = data.availability.find((item) => item.id === profile.id && item.date === date);
    if (!day || day.status === 'unknown') return reject('availability_unknown', 'Disponibilité à confirmer pour cette date.', { pending: true });
    if (day.status === 'absent') return reject('absence', 'Indisponibilité confirmée ce jour.');
    const month = date.slice(0, 7);
    const balance = monthBalance(profile, month, monthlyMinutes(data.assignments, profile.id, month), monthlyMinutes(drafts, profile.id, month));
    if (!balance) return reject('monthly_unknown', 'Contrat horaire ou heures déjà engagées à confirmer pour ce mois.', { pending: true });
    if (request.duration > balance.remaining) return reject('monthly_cap', `Plafond mensuel de l’intervenant · ${Math.max(0, balance.remaining)} min disponibles pour ${request.duration} min demandées.`);

    const visits = [...data.assignments, ...drafts].filter((item) => item.id === profile.id && item.date === date)
      .sort((a, b) => a.start - b.start);
    const firstStart = Math.max(day.start, request.start);
    const lastStart = Math.min(day.end, request.end) - request.duration;
    if (firstStart > lastStart) return reject('availability_short', 'Disponibilité insuffisante pour toute la durée.');

    let closestFailure;
    let pending;
    for (let start = firstStart; start <= lastStart; start += 1) {
      const end = start + request.duration;
      if (visits.some((visit) => visit.start < end && start < visit.end)) continue;
      const previous = visits.reduce((latest, visit) => visit.end <= start && (!latest || visit.end >= latest.end) ? visit : latest, null);
      const next = visits.find((visit) => visit.start >= end);
      const inbound = previous
        ? { kind: 'Intervention précédente', place: previous.place, commune: previous.commune, time: previous.end }
        : { kind: 'Point de départ', place: day.departure, time: day.departureTime };
      const outbound = next ? { kind: 'Intervention suivante', place: next.place, commune: next.commune, time: next.start } : null;
      const before = data.trips.get(`${date}|${inbound.place}|${request.place}`);
      const after = outbound ? data.trips.get(`${date}|${request.place}|${outbound.place}`) : null;
      const missingBefore = !Number.isFinite(before) || before < 0 || !Number.isFinite(inbound.time);
      const missingAfter = outbound && (!Number.isFinite(after) || after < 0);
      const beforeMargin = missingBefore ? null : start - inbound.time - before;
      const afterMargin = outbound && !missingAfter ? outbound.time - end - after : null;
      const tightest = Math.min(beforeMargin ?? Infinity, afterMargin ?? Infinity);

      if (tightest < 0) {
        if (!closestFailure || tightest > closestFailure.margin) {
          const outboundFails = afterMargin === tightest;
          closestFailure = {
            margin: tightest, start, end,
            reason: outboundFails
              ? `${after} min requises vers ${outbound.place} · ${outbound.time - end} min disponibles.`
              : `${before} min requises depuis ${inbound.place} · ${start - inbound.time} min disponibles.`,
          };
        }
        continue;
      }
      if (missingBefore || missingAfter) {
        const reason = missingBefore
          ? `${inbound.kind} ou durée du trajet à confirmer${inbound.place ? ` (${inbound.place} → ${request.place})` : ''}.`
          : `Durée du trajet à confirmer (${request.place} → ${outbound.place}).`;
        pending ||= reject('travel_unknown', reason, { pending: true });
        continue;
      }
      return {
        id: profile.id, start, end, qualification: proof.code, balance,
        inbound: { ...inbound, minutes: before, margin: beforeMargin },
        outbound: outbound ? { ...outbound, minutes: after, margin: afterMargin } : null,
      };
    }
    if (pending) return pending;
    if (closestFailure) return reject('travel_insufficient', closestFailure.reason, { closest: closestFailure });
    return reject('overlap', 'Chevauchement avec une intervention déjà planifiée.');
  }

  function plan(request, data, selections = {}) {
    if (!request) return { rows: [], covered: 0, remaining: 0, undecided: 0, blocked: 0, budget: 0, uncoveredDates: 0, overflow: 0, totalDemand: 0 };
    const budget = Math.max(0, request.contract - request.consumed);
    const dates = monthDates(request.month, request.weekday);
    const drafts = [];
    for (const date of dates) {
      const person = data.profiles.find(p => p.id === selections[date]);
      if (!person || (drafts.length + 1) * request.duration > budget) continue;
      const slot = assess(request, person, date, data, drafts);
      if (slot.qualification) drafts.push({ ...slot, date, place: request.place, commune: request.commune });
    }
    const rows = dates.map((date) => {
      if (budget < request.duration) return { date, options: [], rejected: [], reason: 'Le solde du contrat ne couvre pas une intervention complète.' };
      if (data.profiles.length === 0) return { date, options: [], rejected: [], reason: 'Aucun profil ni aucune tournée de référence pour cette demande.' };
      const chosen = drafts.find(slot => slot.date === date);
      const otherDates = drafts.filter(slot => slot.date !== date);
      const assessments = data.profiles.map((profile) => assess(request, profile, date, data, otherDates));
      const options = assessments.filter(item => item.qualification).sort((a, b) => Number(b.id === chosen?.id) - Number(a.id === chosen?.id) || a.start - b.start || a.id.localeCompare(b.id)).slice(0, 2);
      return { date, options, rejected: assessments.filter((item) => item.reason), chosen };
    });
    const covered = drafts.length * request.duration;
    const totalDemand = dates.length * request.duration;
    return {
      rows, budget, covered, totalDemand, remaining: budget - covered,
      undecided: rows.filter((row) => row.options.length > 0 && !row.chosen).length,
      blocked: rows.filter((row) => row.options.length === 0).length,
      uncoveredDates: budget > 0 ? Math.max(0, dates.length - Math.floor(budget / request.duration)) : dates.length,
      overflow: Math.max(0, budget - totalDemand),
    };
  }

  const api = { DEMO_MONTH, TIMEZONE, QUALIFICATIONS, SCENARIOS, DATA_TABLES, toMinutes, clock, monthDates, demo, assess, plan, monthBalance, monthlyMinutes };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Planning = api;
})(globalThis);
