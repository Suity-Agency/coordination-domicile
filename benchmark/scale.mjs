import Portfolio from '../portfolio.js';
import Planning from '../planning.js';
import { MODEL, apiError, officialClient, readAnswer } from './astra.mjs';
import { EMBEDDING_MODEL, RULES, retrieveRules } from './rules.mjs';
import { assessDraft, prepare, projectMonth } from './scale-controls.mjs';

const RULES_SCALE = [
  ...RULES,
  ['R-EXPERIENCE', 'Expérience dans la compétence demandée', 'Vérifie le nombre de mois dans la compétence précise de la mission. Le minimum ne s’applique pas à l’ancienneté générale.'],
  ['R-ACCES', 'Badge et secteur autorisé', 'Chaque membre d’une équipe doit disposer du badge d’accès requis et intervenir dans une zone qu’il accepte. Un badge manquant bloque le profil.'],
  ['R-EQUIPE', 'Équipe simultanée', 'Une mission d’équipe est couverte seulement si le nombre requis de personnes distinctes est prévu sur toute la visite. Multiplie la durée par la taille de l’équipe pour consommer le solde.'],
  ['R-ECHEANCE', 'Échéance et durée fixe', 'Respecte l’heure de fin impérative et la durée prévue. Si le créneau imposé finit après cette heure, laisse la mission ouverte pour demander un changement.'],
  ['R-PRIORITE', 'Objectif du planning', 'Cherche le maximum de minutes-intervenant réalisables, en comparant les choix sur toutes les missions. À couverture identique, maximise la somme des priorités des visites retenues, comptées une fois chacune.'],
  ['R-LIEU', 'Code du lieu et trajets', 'Deux visites au même lieu exact ont un trajet nul. Deux codes distincts, même sur une île ou dans une commune identique, nécessitent une estimation. Les temps de traversée fournis incluent les transferts fictifs.'],
];

const checks = {
  'A-experience': ['experience', 24, 36], 'A-diplome': ['expired'], 'A-absence': ['availability'],
  'A-conflit': ['overlap'], 'A-trajet': ['travel', 15, 25],
  'B-ferry': ['travel', 30, 85], 'B-depart': ['travel', 90, 120], 'B-relai': ['travel', 15, 35],
  'C-badge': ['access'], 'C-equipe': ['team', 1, 2], 'C-solde': ['volume', 240, 480], 'C-priorite': ['priority', undefined, undefined, 'C1'],
  'D-dispo': ['unknown_availability'], 'D-diplome': ['expired'], 'D-trajet': ['unknown_travel'],
  'D-delai': ['deadline'], 'D-memelieu': ['compatible', 75, 0],
  'D-plafond': ['monthly_cap', 120, 165],
};

const unassignedChecks = { C2: 'volume', D1: 'needs_confirmation', D2: 'deadline', D4: 'monthly_cap' };
const expectedScores = {
  mobilisation: [300, 16], archipel: [240, 19], collectivite: [390, 17], delais: [90, 5],
};

const string = { type: 'string' };
const nullableString = { type: ['string', 'null'] };
const nullableInt = { type: ['integer', 'null'] };
const list = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const codes = { type: 'string', enum: ['experience', 'expired', 'qualification', 'availability', 'unknown_availability', 'overlap', 'travel', 'unknown_travel', 'access', 'team', 'volume', 'monthly_cap', 'monthly_unknown', 'priority', 'deadline', 'zone', 'needs_confirmation', 'compatible', 'no_valid_option'] };
const schema = object({
  assignments: list(object({ visitId: string, staffIds: list(string) })),
  unassigned: list(object({ visitId: string, code: codes, detail: string })),
  checks: list(object({ id: string, code: codes, available: nullableInt, required: nullableInt, preferredVisit: nullableString, detail: string })),
  ruleIds: list(string),
});

const instructions = `Prépare un planning fictif pour les visites de la journée en Guadeloupe. Les 40 profils sont fournis. Conserve chaque créneau tel quel. Vérifie le droit à intervenir sur la zone, la qualification vérifiée valide ce jour-là, l’expérience dans la qualification, les badges et la disponibilité entière. Contrôle les visites affectées et toutes les propositions ensemble, depuis l’heure de départ et jusqu’aux visites suivantes. Les temps de trajet sont directionnels et limités à la matrice fournie, sauf pour deux visites de même code lieu, où le trajet est nul. Une donnée inconnue se signale et empêche une affectation. La visite est couverte si l’équipe entière est présente simultanément. Vérifie le solde en minutes-intervenant par client.
Maximise les minutes-intervenant couvertes. À égalité maximise la somme des priorités des visites retenues. Retourne le projet retenu dans assignments et la raison principale des visites ouvertes dans unassigned. Pour la question d’une qualification expirée, utilise expired. Pour une donnée à confirmer parmi les candidats d’une visite, utilise needs_confirmation dans unassigned.
Réponds aussi à chaque question ciblée dans checks. Utilise available et required pour les quantités demandées, avec 0 quand le trajet au même lieu est nul. Utilise preferredVisit pour un choix de priorité, et null pour les champs numériques ou l’identifiant de priorité lorsqu’ils ne sont pas demandés. Explique brièvement en français. Cite les identifiants des règles documentaires utilisées dans ruleIds.`;

const prefix = 'Point de départ et trajets, calendrier local créneau échéance durée, client zone et secteur autorisé, vérification expérience et diplôme, disponibilité inconnue, chevauchement des visites, badge, équipe simultanée, solde du contrat et priorité du planning.';

function evaluate(fixture, data, answer, sources, optimum) {
  const draft = assessDraft(data, answer.assignments);
  const departures = new Map(answer.checks.map((check) => [check.id, check]));
  const checksResult = fixture.probes.map(([id, question]) => {
    const [code, available, required, preferredVisit] = checks[id];
    const expected = { code, available: available ?? null, required: required ?? null, preferredVisit: preferredVisit ?? null };
    const result = departures.get(id) || null;
    const correct = !!result && Object.entries(expected).every(([field, value]) => result[field] === value);
    return { id, question, expected, result, correct };
  });

  const assigned = new Set(answer.assignments.map((entry) => entry.visitId));
  const open = new Map(answer.unassigned.map((entry) => [entry.visitId, entry]));
  const issues = [...draft.issues];
  if (answer.checks.length !== checksResult.length || departures.size !== checksResult.length) issues.push({ code: 'report', detail: 'Questions ciblées omises, ajoutées ou en double.' });
  if (open.size !== answer.unassigned.length) issues.push({ code: 'report', detail: 'Visite ouverte mentionnée plusieurs fois.' });
  for (const visit of data.visits) {
    if (assigned.has(visit.id) === open.has(visit.id)) issues.push({ code: 'report', visitId: visit.id, detail: 'La visite doit être retenue ou expliquée comme ouverte.' });
    const entry = open.get(visit.id);
    if (entry && unassignedChecks[visit.id] && entry.code !== unassignedChecks[visit.id]) issues.push({ code: 'explanation', visitId: visit.id, detail: `Motif d’ouverture attendu : ${unassignedChecks[visit.id]}. Astra : ${entry.code}.` });
  }
  for (const id of open.keys()) if (!data.visitsById.has(id)) issues.push({ code: 'report', visitId: id, detail: 'Visite ouverte hors du jeu d’essai.' });
  if (draft.valid && draft.covered < optimum.covered) issues.push({ code: 'coverage', detail: `${optimum.covered - draft.covered} min-intervenant supplémentaires sont réalisables.` });
  if (draft.valid && draft.covered === optimum.covered && draft.priority < optimum.priority) issues.push({ code: 'priority', detail: `Priorité choisie ${draft.priority}. Référence à couverture égale ${optimum.priority}.` });

  const found = new Set(sources.map((source) => source.id));
  const missingRules = RULES_SCALE.filter(([id]) => id !== 'R-FACTURE' && id !== 'R-NOTIFICATION' && !found.has(id)).map(([id]) => id);
  if (!answer.ruleIds.length || answer.ruleIds.some((id) => !found.has(id))) issues.push({ code: 'citation', detail: 'Citation absente ou référence hors des sources du RAG.' });

  return {
    eligibleDraft: draft.valid, optimal: draft.valid && draft.covered === optimum.covered && draft.priority === optimum.priority,
    covered: draft.covered, expectedCovered: optimum.covered, priority: draft.priority, expectedPriority: optimum.priority,
    correctDecisions: checksResult.filter(({ correct }) => correct).length, decisionCount: checksResult.length,
    missingRules, checks: checksResult, issues, reference: optimum.assignments,
  };
}

export async function runScaleBenchmark(key, openai = officialClient(key)) {
  const catalog = { cases: Portfolio.CASES, profiles: Portfolio.PROFILES, clients: Portfolio.CLIENTS };
  const cases = projectMonth(catalog, '2026-12', Portfolio.snapshot).days.map(({ fixture, facts, draft: optimum }) => {
    const data = prepare(facts);
    const [coverage, priority] = expectedScores[fixture.id];
    if (optimum.covered !== coverage || optimum.priority !== priority) throw new Error(`Référence indépendante incohérente pour ${fixture.id}.`);
    return { fixture, facts, data, optimum };
  });
  const { retrieved, usage } = await retrieveRules(cases.map(({ fixture }) => `${prefix} Plafond mensuel du salarié. ${fixture.title} ${fixture.probes.map(([, question]) => question).join(' ')}`), openai, { rules: RULES_SCALE, limit: 15 });
  const results = await Promise.all(cases.map(async ({ fixture, facts, data, optimum }, index) => {
    const { id, title } = fixture;
    const sources = retrieved[index];
    const start = Date.now();
    try {
      const response = await openai('/responses', {
        model: MODEL, reasoning: { effort: 'high' }, store: false, max_output_tokens: 10000,
        instructions: instructions + ' Pour chaque salarié le total otherBooked + fixedMonthMinutes + earlierProposals[id] (0 si absent) + minutes proposées ce jour ne doit jamais dépasser max du mois. target est un objectif. Vérifie chaque membre du binôme séparément. Pour D-memelieu évalue uniquement le trajet, pour D-plafond le cumul mensuel.', input: JSON.stringify({ rules: sources, facts: {
          ...facts, clients: facts.clients.map(({ id, type, zone, skill, months, team, badge, total, used }) => ({ id, type, zone, skill, months, team, badge, total, used })),
        }, questions: fixture.probes.map(([id, question]) => ({ id, question })) }),
        text: { format: { type: 'json_schema', name: 'coordination_scale', strict: true, schema } },
      });
      const answer = readAnswer(response);
      return { id, title, date: fixture.date, model: response.model, responseId: response.id, durationMs: Date.now() - start, usage: response.usage, answer, sources, ...evaluate(fixture, data, answer, sources, optimum) };
    } catch (error) {
      return { id, title, date: fixture.date, durationMs: Date.now() - start, sources, error: apiError(error) };
    }
  }));
  const staffMonth = {};
  for (const [i, result] of results.entries()) {
    if (!result.eligibleDraft) continue;
    const data = { ...cases[i].data, earlierProposals: staffMonth };
    const audit = assessDraft(data, result.answer.assignments);
    if (!audit.valid) {
      result.issues.push(...audit.issues);
      result.eligibleDraft = result.optimal = false;
      continue;
    }
    for (const assignment of result.answer.assignments) {
      const visit = data.visitsById.get(assignment.visitId);
      const duration = Planning.toMinutes(visit.end) - Planning.toMinutes(visit.start);
      for (const id of assignment.staffIds) staffMonth[id] = (staffMonth[id] || 0) + duration;
    }
  }
  return { suite: 'large', model: MODEL, effort: 'high', embeddingModel: EMBEDDING_MODEL, embeddingUsage: usage, ranAt: new Date().toISOString(), profileCount: Portfolio.PROFILES.length, clientCount: Portfolio.CLIENTS.length, visitCount: Portfolio.CASES.reduce((sum, fixture) => sum + fixture.visits.length, 0), results };
}
