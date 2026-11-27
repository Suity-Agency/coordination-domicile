// Small fictitious corpus. CARL IA combines retrieval by terms and vector similarity.
export const RULES = [
  ['R-PLAFOND-SALARIE', 'Contrat horaire mensuel de chaque intervenant', 'Additionne les heures déjà engagées et les propositions sur toutes les dates et tous les clients du même mois. Un binôme consomme la durée entière pour chacun. Le plafond individuel est impératif, même si le client a du solde. Un cumul ou un plafond inconnu nécessite confirmation.'],
  ['R-CALENDRIER', 'Calendrier local et créneau', 'Calcule les dates de la récurrence dans le mois demandé en heure de Guadeloupe. Chaque visite doit durer exactement le temps prévu et tenir entière dans la plage acceptée par le client.'],
  ['R-VOLUME', 'Solde du contrat', 'Calcule le volume restant à servir en retranchant les minutes déjà servies ou réservées du plafond contractuel. La somme des minutes retenues reste dans ce solde. Indique le solde avant planning, les minutes couvertes et les minutes restantes après proposition.'],
  ['R-QUALIFICATION', 'Qualification et diplôme', 'Exige le code de qualification demandé, avec justificatif vérifié et valide à la date de la visite. Une autre compétence ne vaut pas équivalence.'],
  ['R-DISPONIBILITE', 'Disponibilité et absence', 'Vérifie une disponibilité confirmée sur toute la durée. Une absence confirmée écarte le profil pour cette date. Une disponibilité inconnue demande une confirmation.'],
  ['R-CHEVAUCHEMENT', 'Chevauchement des visites', 'Écarte les créneaux qui chevauchent une visite déjà affectée ou une proposition retenue pour la même personne. Une visite qui finit exactement au début de l’autre ne chevauche pas, mais le trajet doit encore être possible. Les options d’une même date sont des alternatives.'],
  ['R-DEPART', 'Première visite et point de départ', 'Pour la première visite de la journée, utilise le point et l’heure de départ déclarés de l’intervenant. Compare le temps disponible avant la visite à la durée du trajet depuis ce point.'],
  ['R-TRAJET', 'Trajets avant et après la visite', 'Vérifie séparément les trajets depuis la visite précédente et jusqu’à la visite suivante. Compare le temps disponible à la durée du trajet orienté pour la date. La commune seule ne permet pas de conclure. Une marge de zéro minute est possible dans ces scénarios.'],
  ['R-INCONNU', 'Informations à confirmer', 'Un trajet absent de la matrice ou une disponibilité incertaine doit être signalé. Un profil dont la faisabilité reste incertaine ne peut pas être retenu. Si un blocage confirmé suffit à écarter le profil, indique ce blocage.'],
  ['R-FACTURE', 'Préparation des factures', 'Le traitement comptable rapproche les prestations réalisées avec les factures émises.'],
  ['R-NOTIFICATION', 'Préparation des notifications', 'Une notification est préparée après la revue du responsable et la confirmation du canal par le destinataire.'],
];

export const EMBEDDING_MODEL = 'text-embedding-3-small';

function tokens(text) {
  return new Set(text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z]{4,}/g) || []);
}

function cosine(left, right) {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] ** 2;
    rightNorm += right[index] ** 2;
  }
  return dot / (Math.sqrt(leftNorm * rightNorm) || 1);
}

export async function retrieveRules(queries, openai, { rules = RULES, limit = 9 } = {}) {
  const corpus = rules.map(([, title, text]) => `${title}. ${text}`);
  const response = await openai('/embeddings', { model: EMBEDDING_MODEL, input: [...corpus, ...queries] });
  const vectors = [...response.data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
  if (vectors.length !== corpus.length + queries.length || vectors.some((vector) => !vector?.length || vector.length !== vectors[0].length)) {
    throw new Error('Réponse d’embeddings incomplète.');
  }

  const docTokens = corpus.map(tokens);
  const retrieved = queries.map((query, queryIndex) => {
    const words = tokens(query);
    const vector = vectors[corpus.length + queryIndex];
    const ranking = rules.map((rule, index) => ({
      rule, semantic: cosine(vector, vectors[index]),
      lexical: [...words].filter((word) => docTokens[index].has(word)).length,
    }));
    const bySemantic = [...ranking].sort((a, b) => b.semantic - a.semantic);
    const byLexical = [...ranking].sort((a, b) => b.lexical - a.lexical);
    const score = (item) => 1 / (10 + bySemantic.indexOf(item)) + (item.lexical ? 1.2 / (10 + byLexical.indexOf(item)) : 0);
    return ranking.sort((a, b) => score(b) - score(a)).slice(0, limit).map(({ rule: [id, title, text] }) => ({ id, title, text }));
  });
  return { retrieved, usage: response.usage ?? null };
}
