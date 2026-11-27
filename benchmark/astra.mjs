import Planning from '../planning.js';
import { grade } from './grade.mjs';
import { EMBEDDING_MODEL, retrieveRules } from './rules.mjs';

export const MODEL = 'gpt-6.2-astra';
const EFFORT = 'high';
const text = { type: 'string' };
const optionalText = { type: ['string', 'null'] };
const number = { type: 'integer' };
const optionalNumber = { type: ['integer', 'null'] };
const list = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const enumText = (...values) => ({ type: 'string', enum: values });
const leg = object({ from: text, to: text, available_minutes: optionalNumber, required_minutes: optionalNumber });
const optionalLeg = { anyOf: [leg, { type: 'null' }] };
const slot = { id: text, start: optionalText, end: optionalText };
const candidate = object({
  ...slot,
  verdict: enumText('compatible', 'excluded', 'needs_confirmation'),
  reason: enumText('compatible', 'qualification_invalid', 'absence', 'availability_unknown', 'availability_short', 'overlap', 'travel_unknown', 'travel_insufficient', 'monthly_unknown', 'monthly_cap'),
  explanation: text,
  qualification_code: optionalText,
  availability_start: optionalText,
  availability_end: optionalText,
  before: optionalLeg,
  after: optionalLeg,
  sources: list(text),
});
const schema = object({
  timezone: text,
  balance: object({ before: number, covered: number, remaining: number }),
  dates: list(object({ date: text, candidates: list(candidate) })),
  project: list(object({ date: text, ...slot })),
});

const instructions = `Analyse un planning d’aide à domicile à partir des faits fictifs et des règles documentaires transmis. Le dossier contient la simulation entière. Les heures correspondent au fuseau indiqué. Les trajets sont directionnels et spécifiques à la date. Utilise les règles applicables et cite leurs identifiants dans sources.
Calcule toi-même les dates de récurrence. Donne pour chaque date le verdict pour chaque profil et une explication factuelle courte en français. Pour un profil compatible, indique un seul créneau réellement faisable, la qualification vérifiée et la fenêtre de disponibilité utilisée. start et end suivent HH:MM. Ces champs prennent la valeur null lorsqu’ils ne s’appliquent pas. before et after décrivent chaque trajet avec ses deux codes lieu et les minutes disponibles et nécessaires. Utilise null pour un trajet sans visite adjacente ou un nombre inconnu. Pour un blocage par trajet trop long, donne les minutes au meilleur créneau encore permis par les autres contraintes. Pour un trajet inconnu, indique les points connus et required_minutes à null.
Forme un projet mensuel en choisissant au plus une option compatible déjà listée par date. Recherche le maximum d’heures couvertes dans la limite du contrat. Explique les données inconnues et les exclusions dans le diagnostic par profil. Le bilan before, covered et remaining est exprimé en minutes.`;

const retrievalQuery = 'Calendrier local du mois, dates de récurrence, heure de Guadeloupe, durée entière et créneau accepté. Solde du contrat volume réservé, qualification diplôme justificatif, disponibilité absence confirmée, chevauchement visites déjà affectées, première visite point de départ et trajets avant après, temps disponible, trajet inconnu à confirmer.';

function makeInput(data) {
  const { request, profiles, availability, assignments, trips } = data;
  return {
    timezone: Planning.TIMEZONE,
    request: {
      client: request.client, place: request.place, commune: request.commune,
      month: request.month, recurrence: 'Tous les mardis', duration_minutes: request.duration,
      accepted_from: Planning.clock(request.start), accepted_to: Planning.clock(request.end),
      contract_minutes: request.contract, already_served_or_reserved_minutes: request.consumed,
      required_qualification: request.qualification,
    },
    profiles: profiles.map(person => ({
      id: person.id, qualifications: person.qualifications,
      monthlyBalance: Planning.monthBalance(person, request.month, Planning.monthlyMinutes(assignments, person.id, request.month)),
    })),
    qualification_labels: Planning.QUALIFICATIONS,
    availability: availability.map(({ start, end, departureTime, ...item }) => ({ ...item, start: Planning.clock(start), end: Planning.clock(end), departure_time: Planning.clock(departureTime) })),
    existing_visits: assignments.map(({ start, end, ...item }) => ({ ...item, start: Planning.clock(start), end: Planning.clock(end) })),
    trips: [...trips].map(([key, minutes]) => {
      const [date, from, to] = key.split('|');
      return { date, from, to, minutes };
    }),
  };
}

export function officialClient(key) {
  return async (endpoint, body) => {
    const response = await fetch(`https://api.openai.com/v1${endpoint}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(endpoint === '/embeddings' ? 20000 : 100000),
    });
    const data = await response.json();
    if (!response.ok) {
      const code = [data.error?.code, data.error?.type].find((value) => typeof value === 'string' && /^[a-z0-9_]{1,60}$/.test(value)) || 'request_failed';
      throw new Error(`OpenAI HTTP ${response.status} (${code})`);
    }
    return data;
  };
}

export function readAnswer(response) {
  if (response.status !== 'completed') throw new Error(`Réponse OpenAI ${response.status === 'incomplete' ? 'incomplète' : 'non terminée'}.`);
  const parts = response.output.filter((item) => item.type === 'message').flatMap((item) => item.content);
  if (parts.some((part) => part.type === 'refusal')) throw new Error('Astra a refusé de répondre.');
  const output = parts.filter((part) => part.type === 'output_text').map((part) => part.text).join('');
  if (!output) throw new Error('Astra a renvoyé une réponse vide.');
  return JSON.parse(output);
}

export async function runBenchmark(key, openai = officialClient(key)) {
  const cases = Planning.SCENARIOS.map((scenario) => ({ ...scenario, data: Planning.demo(scenario.id) }));
  const { retrieved, usage } = await retrieveRules(cases.map(({ title }) => `${title}. ${retrievalQuery} Plafond mensuel individuel du salarié.`), openai);
  const results = await Promise.all(cases.map(async ({ id, title, data }, index) => {
    const sources = retrieved[index];
    const start = Date.now();
    try {
      const response = await openai('/responses', {
        model: MODEL, reasoning: { effort: EFFORT }, store: false, max_output_tokens: 14000,
        instructions: instructions + ' Le monthlyBalance de chaque salarié est en minutes et inclut toutes les affectations existantes. Évalue chaque candidat isolément avant les choix. Dans le projet, cumule toutes ses nouvelles visites sur le mois dans la limite de remaining. Une balance inconnue bloque le choix.',
        input: JSON.stringify({ rules: sources, facts: makeInput(data) }),
        text: { format: { type: 'json_schema', name: 'planning_audit', strict: true, schema } },
      });
      const answer = readAnswer(response);
      return {
        id, title, model: response.model, responseId: response.id, durationMs: Date.now() - start,
        usage: response.usage ?? null, sources, answer, ...grade(id, data, answer, sources),
      };
    } catch (error) {
      return { id, title, durationMs: Date.now() - start, sources, error: apiError(error) };
    }
  }));
  return { model: MODEL, effort: EFFORT, embeddingModel: EMBEDDING_MODEL, embeddingUsage: usage, ranAt: new Date().toISOString(), results };
}

export function apiError(error) {
  if (error?.name === 'TimeoutError') return 'Délai de réponse OpenAI dépassé.';
  const message = error?.message || '';
  return /^(?:OpenAI HTTP \d{3} \([a-z0-9_]+\)|Réponse d’embeddings incomplète\.|Réponse OpenAI (?:incomplète|non terminée)\.|Astra a (?:refusé de répondre|renvoyé une réponse vide)\.)$/.test(message)
    ? message : 'Échec de l’analyse OpenAI ou de la lecture du résultat.';
}
