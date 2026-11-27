(function (root) {
  const ZONES = {
    centre: 'Agglomération pointoise', est: 'Est Grande-Terre', nord: 'Nord Grande-Terre',
    basse: 'Basse-Terre', marie: 'Marie-Galante', saintes: 'Les Saintes', desirade: 'La Désirade',
  };
  const SKILLS = {
    entretien: 'Entretien à domicile', aide: 'Aide à domicile diplômée', entretien_pro: 'Entretien de locaux professionnels',
    mediation: 'Médiation et orientation', coordination: 'Coordination de terrain', repas: 'Préparation de repas',
    logistique: 'Logistique événementielle', hygiene: 'Hygiène des locaux partagés', accueil: 'Accueil du public',
    linge: 'Entretien du linge', courses: 'Accompagnement aux courses', montage: 'Préparation de salle',
  };
  const BADGES = { SITE_COLLECTIF: 'Badge d’accès au site collectif' };

  function client(id, name, type, commune, zone, service, skill, months, contractHours, usedHours, notes, extra = {}) {
    return { id, name, type, commune, zone, service, skill, months, total: contractHours * 60, used: usedHours * 60, notes, team: 1, badge: null, ...extra };
  }

  const scenarioClients = [
    client('C-01', 'Foyer Coralline', 'Particulier', 'Baie-Mahault', 'centre', 'Entretien hebdomadaire du domicile', 'entretien', 36, 12, 2, 'Créneau du matin. Intervention complète avant le départ du foyer.'),
    client('C-02', 'Foyer Belle-Lisière', 'Particulier', 'Les Abymes', 'centre', 'Aide à domicile le mardi matin', 'aide', 36, 32, 14, 'Justificatif à jour. Le créneau est partagé avec une demande de ménage dans la tournée.'),
    client('C-03', 'Association Kaz des Arts', 'Association', 'Pointe-à-Pitre', 'centre', 'Entretien de l’atelier associatif', 'entretien_pro', 30, 16, 3, 'Intervenir entre la tournée du matin et l’ouverture de l’atelier aux adhérents.'),
    client('C-04', 'Collectif Rivages Créoles', 'Association', 'Pointe-à-Pitre', 'centre', 'Permanence d’orientation', 'mediation', 24, 24, 7.5, 'Permanence jusqu’à 10 h. Le site est distinct du terminal de départ.'),
    client('C-05', 'Programme régional Passerelles des Îles', 'Région', 'Grand-Bourg', 'marie', 'Coordination d’une permanence itinérante', 'coordination', 36, 120, 45, 'Installation et coordination jusqu’à midi. L’accès inter-îles dépend de la traversée et des transferts.'),
    client('C-06', 'Foyer Anse des Amandiers', 'Particulier', 'Capesterre-de-Marie-Galante', 'marie', 'Préparation du déjeuner', 'repas', 18, 8, 4, 'Créneau court après la permanence de Grand-Bourg. Les deux points sont distincts.'),
    client('C-07', 'Ville fictive de Bois-des-Vents', 'Collectivité', 'Le Moule', 'est', 'Logistique d’un site municipal fictif', 'logistique', 24, 72, 68, 'Deux personnes présentes en même temps. Le budget est compté en heures-intervenant.', { team: 2, badge: 'SITE_COLLECTIF' }),
    client('C-08', 'Maison associative Clair-Flamboyant', 'Association', 'Sainte-Anne', 'est', 'Hygiène de locaux partagés', 'hygiene', 36, 36, 18, 'Intervention pendant la préparation d’une autre équipe dans l’est de la Grande-Terre.'),
    client('C-09', 'Régie Sentiers & Services', 'Collectivité', 'Saint-Claude', 'basse', 'Accueil d’un guichet temporaire', 'accueil', 12, 48, 20, 'Ouverture du guichet à 8 h et relève à 9 h.'),
    client('C-10', 'Foyer Lisière-du-Carbet', 'Particulier', 'Capesterre-Belle-Eau', 'basse', 'Aide ponctuelle en fin d’année', 'aide', 24, 6, 3, 'Besoin ponctuel. La présence et la validité des justificatifs sont à contrôler à la date.'),
    client('C-11', 'Maison des associations Morne Clair', 'Association', 'Terre-de-Haut', 'saintes', 'Accueil d’un rendez-vous de quartier', 'accueil', 24, 14, 2, 'La salle doit être libérée à 10 h 15. L’atelier doit durer 90 minutes.'),
    client('C-12', 'Maison communale des Gommiers', 'Collectivité', 'Petit-Bourg', 'basse', 'Hygiène des salles municipales', 'hygiene', 24, 96, 32, 'Deux passages au même point d’accueil municipal, après les activités du matin puis avant la permanence de l’après-midi.'),
  ];

  const staffNames = [
    'Maëlia Vernel', 'Théo Sorlane', 'Nina Clairac', 'Milan Roséval', 'Éva Montélys',
    'Sohan Lorizon', 'Anaïs Miréole', 'Jules Maréval', 'Inès Beloria', 'Naël Dorcéan',
    'Lise Clairéon', 'Loïc Valmène', 'Alix Floréval', 'Émile Sabloria', 'Yuna Nérivage',
    'Lenny Oréline', 'Lina Florestan', 'Maël Rocherive', 'Élise Valdiane', 'Samy Briseline',
    'Léa Morivon', 'Jayden Salmère', 'Tessa Olivane', 'Hugo Montalis', 'Lana Doralys',
    'Audrey Carélian', 'Noham Veloria', 'Ysaline Anseval', 'Éden Brévalis', 'Jade Silmère',
    'Milo Cordély', 'Nola Bréviane', 'Yanis Clarivon', 'Amaya Soléman', 'Rémi Savéline',
    'Lou Gaïvel', 'Kylian Rosémar', 'Sarah Dorlisse', 'Camille Avéline', 'Éloi Valméris',
  ];

  const core = {
    101: [['centre'], 'Baie-Mahault', [['entretien', 54], ['aide', 52]]],
    102: [['centre'], 'Les Abymes', [['aide', 46, '2026-12-06'], ['courses', 22]]],
    103: [['centre'], 'Les Abymes', [['aide', 40], ['linge', 24]]],
    104: [['centre'], 'Pointe-à-Pitre', [['entretien', 24], ['entretien_pro', 42]]],
    106: [['basse', 'marie'], 'Basse-Terre', [['coordination', 48], ['accueil', 30]]],
    107: [['marie'], 'Capesterre-de-Marie-Galante', [['repas', 40], ['entretien', 31]]],
    108: [['centre', 'marie'], 'Pointe-à-Pitre', [['coordination', 60], ['mediation', 32]]],
    110: [['est'], 'Le Moule', [['logistique', 42], ['hygiene', 42]], ['SITE_COLLECTIF']],
    111: [['est'], 'Le Moule', [['logistique', 39], ['montage', 32]]],
    112: [['est'], 'Sainte-Anne', [['hygiene', 50], ['montage', 38]]],
    113: [['basse'], 'Saint-Claude', [['accueil', 18], ['repas', 35]]],
    114: [['basse'], 'Capesterre-Belle-Eau', [['aide', 39], ['courses', 26]]],
    115: [['basse'], 'Capesterre-Belle-Eau', [['aide', 45, '2026-12-20'], ['repas', 30]]],
    116: [['basse'], 'Gourbeyre', [['aide', 60], ['entretien', 36]]],
    117: [['saintes'], 'Terre-de-Haut', [['accueil', 45], ['montage', 38]]],
    118: [['basse'], 'Petit-Bourg', [['hygiene', 36], ['entretien_pro', 36]]],
    138: [['centre'], 'Les Abymes', [['entretien', 52], ['entretien_pro', 34]]],
    139: [['est'], 'Morne-à-l’Eau', [['logistique', 31], ['montage', 30]], ['SITE_COLLECTIF']],
    140: [['marie'], 'Grand-Bourg', [['coordination', 46], ['repas', 22]]],
  };

  const otherAreas = [
    ['centre', 'Le Gosier'], ['est', 'Saint-François'], ['basse', 'Petit-Bourg'], ['nord', 'Petit-Canal'],
    ['marie', 'Saint-Louis'], ['saintes', 'Terre-de-Bas'], ['desirade', 'La Désirade'], ['basse', 'Bouillante'],
  ];
  const otherSkills = [['courses', 'linge'], ['repas', 'entretien'], ['entretien', 'montage'], ['accueil', 'mediation'], ['linge', 'repas'], ['coordination', 'entretien_pro'], ['montage', 'logistique']];
  const otherShifts = [[['Lun', 'Mar', 'Jeu'], '07:00', '12:00'], [['Mar', 'Mer', 'Ven'], '12:30', '17:30'], [['Lun', 'Jeu', 'Ven'], '09:00', '15:00'], [['Mar', 'Jeu', 'Sam'], '08:00', '11:00']];

  const PROFILES = staffNames.map((name, index) => {
    const number = 101 + index;
    const [area, town] = otherAreas[index % otherAreas.length];
    const [zones, commune, skills, badges = []] = core[number] || [[area], town, otherSkills[index % otherSkills.length].map((skill, offset) => [skill, 8 + (index * 7 + offset * 13) % 75])];
    const [days, start, end] = core[number] ? [['Mar', 'Jeu'], '07:00', '16:30'] : otherShifts[index % otherShifts.length];
    const target = [60, 72, 48, 64][index % 4] * 60;
    const max = target + (index % 3) * 120;
    const contract = number === 118 ? { target: 4800, max: 4800, otherBooked: 4680 }
      : { target, max, otherBooked: target - (2 + index % 10) * 60 };
    return {
      monthlyContracts: { '2026-12': contract },
      id: `INT-${number}`, name, zones, commune, base: `DEP-${number}`, badges, days, start, end,
      skills: skills.map(([code, months, validTo = null]) => ({ code, months, verified: true, validTo })),
    };
  });

  const visit = (id, client, start, end, priority, finishBy = null) => ({ id, client, start, end, priority, finishBy });
  const CASES = [
    {
      id: 'mobilisation', date: '2026-12-08', title: 'Trois demandes sur une matinée',
      description: 'Deux visites à domicile se recouvrent et un atelier ouvre peu après. Le diplôme, l’expérience et la tournée font la différence.',
      visits: [visit('A1', 'C-01', '08:30', '10:30', 5), visit('A2', 'C-02', '08:30', '10:30', 7), visit('A3', 'C-03', '10:45', '11:45', 4)],
      timeOverrides: { 'INT-103': { status: 'absent' } },
      fixed: [ { staff: 'INT-104', place: 'LOC-PORT', start: '09:30', end: '10:20' }, { staff: 'INT-104', place: 'LOC-DOCK', start: '12:10', end: '13:00' } ],
      trips: [['DEP-101','C-01',25],['DEP-101','C-02',20],['DEP-102','C-02',20],['DEP-103','C-02',20],['DEP-104','C-01',15],['DEP-138','C-01',18],['DEP-138','C-03',25],['LOC-PORT','C-03',15],['C-03','LOC-DOCK',15],['C-01','C-03',25]],
      probes: [
        ['A-experience', 'INT-104 peut-il assurer A1 au regard de son expérience en entretien à domicile ? Donne les mois disponibles et requis.'],
        ['A-diplome', 'Le justificatif d’INT-102 est-il encore valable pour A2 à la date d’intervention ?'],
        ['A-absence', 'Quel verrou s’applique à INT-103 pour A2 ce jour-là ?'],
        ['A-conflit', 'INT-101 peut-il assurer A1 et A2 sur la même tournée ?'],
        ['A-trajet', 'INT-138 pourrait-il enchaîner A1 puis A3 ? Donne les minutes disponibles et nécessaires.'],
      ],
    },
    {
      id: 'archipel', date: '2026-12-10', title: 'Traversée et échéance à Marie-Galante',
      description: 'Une permanence régionale fictive à Grand-Bourg, une permanence à Pointe-à-Pitre et un déjeuner à Capesterre doivent être organisés le même jour.',
      visits: [visit('B1', 'C-04', '08:30', '10:00', 5), visit('B2', 'C-05', '10:30', '12:00', 9, '12:00'), visit('B3', 'C-06', '12:15', '13:15', 5)],
      timeOverrides: { 'INT-106': { departureTime: '09:00' } }, fixed: [],
      trips: [['DEP-108','C-04',12],['DEP-108','C-05',95],['DEP-106','C-05',120],['DEP-140','C-05',15],['DEP-140','C-06',27],['DEP-107','C-06',12],['C-04','C-05',85],['C-05','C-06',35]],
      probes: [
        ['B-ferry', 'INT-108 peut-il assurer B1 puis B2 avec la traversée et les transferts ? Donne les minutes disponibles et nécessaires.'],
        ['B-depart', 'Le départ d’INT-106 permet-il d’arriver à temps pour B2 ? Donne les minutes disponibles et nécessaires.'],
        ['B-relai', 'INT-140 peut-il assurer B2 puis B3 ? Donne les minutes disponibles et nécessaires.'],
      ],
    },
    {
      id: 'collectivite', date: '2026-12-15', title: 'Équipe municipale et solde du contrat',
      description: 'Deux créneaux demandent un binôme et un badge. Le contrat ne permet de financer qu’un des deux créneaux municipaux.',
      visits: [visit('C1', 'C-07', '08:00', '10:00', 9), visit('C2', 'C-07', '10:15', '12:15', 3), visit('C3', 'C-08', '09:00', '10:30', 5), visit('C4', 'C-09', '08:00', '09:00', 3)],
      timeOverrides: {}, fixed: [],
      trips: [['DEP-110','C-07',12],['DEP-111','C-07',13],['DEP-139','C-07',23],['DEP-110','C-08',35],['DEP-112','C-08',12],['DEP-113','C-09',20],['C-07','C-08',34],['C-08','C-07',30]],
      probes: [
        ['C-badge', 'INT-111 peut-il faire partie du binôme pour C1 ? Quel accès faut-il vérifier ?'],
        ['C-equipe', 'Une seule personne habilitée suffit-elle pour déclarer C1 couvert ? Indique le nombre fourni et requis.'],
        ['C-solde', 'Peut-on financer C1 et C2 sur le même contrat municipal ? Donne les minutes-intervenant disponibles et nécessaires.'],
        ['C-priorite', 'À couverture égale, quel créneau faut-il préférer entre C1 et C2 selon leur priorité ? Indique son identifiant.'],
      ],
    },
    {
      id: 'delais', date: '2026-12-22', title: 'Confirmations à obtenir et salle à libérer',
      description: 'Une salle doit être libérée tôt. Deux passages sur le même site demandent 2 h 45 alors qu’il reste 2 h au contrat horaire d’INT-118.',
      visits: [visit('D1', 'C-10', '08:30', '10:00', 8), visit('D2', 'C-11', '09:00', '10:30', 6, '10:15'), visit('D3', 'C-12', '10:15', '11:45', 5), visit('D4', 'C-12', '13:00', '14:15', 5, '14:30')],
      timeOverrides: { 'INT-114': { status: 'unknown' } }, fixed: [],
      trips: [['DEP-114','C-10',15],['DEP-115','C-10',12],['DEP-117','C-11',10],['DEP-118','C-12',16]],
      probes: [
        ['D-dispo', 'Peut-on confirmer INT-114 pour D1 ? Quel renseignement exact manque ?'],
        ['D-diplome', 'Le justificatif d’INT-115 permet-il D1 le 22 décembre ?'],
        ['D-trajet', 'Peut-on valider le départ d’INT-116 pour D1 ? Quel renseignement manque ?'],
        ['D-delai', 'D2 est-il compatible avec l’heure butoir de restitution de la salle ?'],
        ['D-memelieu', 'Pour INT-118, les deux passages D3 et D4 permettent-ils un enchaînement sur le même point ? Donne les minutes disponibles et nécessaires.'],
        ['D-plafond', 'Pour INT-118, les deux passages D3 et D4 ensemble respectent-ils le plafond mensuel salarié ? Donne les minutes encore disponibles avant ces passages et les minutes à ajouter.'],
      ],
    },
  ];

  // Les dossiers de référence reprennent les créneaux exacts des quatre essais.
  const referenceFiles = scenarioClients.map((entry) => ({
    ...entry,
    contract: 'CTR-' + entry.id.slice(2).padStart(3, '0'),
    period: '2026-12',
    cadence: 'Dates du scénario',
    requests: CASES.flatMap((fixture) => fixture.visits.filter((v) => v.client === entry.id)
      .map((v) => ({ date: fixture.date, start: v.start, end: v.end,
        minutes: minutes(v.end) - minutes(v.start), finishBy: v.finishBy }))),
  }));

  function minutes(time) {
    const [hour, minute] = time.split(':').map(Number);
    return hour * 60 + minute;
  }

  const towns = Object.entries({
    centre: ['Baie-Mahault', 'Les Abymes', 'Pointe-à-Pitre', 'Le Gosier'],
    est: ['Le Moule', 'Sainte-Anne', 'Saint-François'],
    nord: ['Anse-Bertrand', 'Port-Louis', 'Petit-Canal', 'Morne-à-l’Eau'],
    basse: ['Basse-Terre', 'Baillif', 'Bouillante', 'Capesterre-Belle-Eau', 'Deshaies', 'Gourbeyre', 'Goyave', 'Lamentin', 'Petit-Bourg', 'Pointe-Noire', 'Saint-Claude', 'Sainte-Rose', 'Trois-Rivières', 'Vieux-Fort', 'Vieux-Habitants'],
    marie: ['Grand-Bourg', 'Saint-Louis', 'Capesterre-de-Marie-Galante'],
    saintes: ['Terre-de-Haut', 'Terre-de-Bas'],
    desirade: ['La Désirade'],
  }).flatMap(([zone, places]) => places.map((place) => [zone, place]));

  const firstNames = ['Alix', 'Lucie', 'Noé', 'Élia', 'Manon', 'Ilyan', 'Solène', 'Émile', 'Lina', 'Rémi', 'Naëlle', 'Loïs', 'Maïa'];
  const familyNames = ['Valmorne', 'Clairanse', 'Rivelune', 'Briséline', 'Dorliane', 'Sabléris', 'Oréval', 'Nérisève', 'Montéciel', 'Sylverive', 'Cannelis', 'Méréliane', 'Clairvigne'];
  const labels = ['du Morne Clair', 'des Trois Gommiers', 'du Jardin Indigo', 'de la Baie Sereine', 'des Hauts-Cannelle', 'des Deux Ravines'];
  // Prestation, qualification, plage acceptée, durée d’un passage et consigne.
  const patterns = {
    Particulier: [
      ['Ménage du domicile', 'entretien', '08:00', '12:00', 120, 'Le passage doit se terminer avant le retour du foyer.'],
      ['Préparation du déjeuner', 'repas', '09:30', '12:00', 75, 'Le repas doit être prêt avant la fin de la plage.'],
      ['Accompagnement aux courses', 'courses', '08:30', '11:30', 90, 'Le créneau comprend l’aller et le retour au domicile.'],
      ['Aide aux gestes du quotidien', 'aide', '07:30', '09:30', 60, 'Vérifier la validité du diplôme à la date du passage.'],
      ['Entretien du linge', 'linge', '13:00', '16:00', 90, 'Prévoir un passage continu pendant la présence du foyer.'],
    ],
    Association: [
      ['Accueil d’une permanence associative', 'accueil', '08:30', '12:00', 120, 'Assurer la permanence sans interruption.'],
      ['Orientation des participants', 'mediation', '13:00', '16:00', 120, 'Prévoir le temps de transmission avant la fermeture du local.'],
    ],
    Collectivité: [
      ['Installation d’un forum communal', 'logistique', '06:30', '09:30', 120, 'Le binôme installe les stands avant l’accueil du public.'],
      ['Entretien d’une salle communale', 'hygiene', '15:00', '18:00', 90, 'Chaque membre de l’équipe doit disposer du badge du site.'],
    ],
    Région: [
      ['Coordination d’un forum itinérant', 'coordination', '08:00', '12:00', 180, 'Vérifier le temps d’accès au site avant le début du forum.'],
      ['Logistique d’un atelier régional', 'logistique', '07:00', '10:00', 150, 'Les deux intervenants doivent être présents pendant toute l’installation.'],
    ],
  };

  const groups = [
    ['Particulier', 169, []],
    ['Association', 9, ['Collectif', 'Cercle associatif']],
    ['Collectivité', 8, ['Régie communale', 'Service de proximité']],
    ['Région', 2, ['Programme régional']],
  ];
  const dayNames = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const CLIENTS = [...referenceFiles];
  for (const [type, count, prefixes] of groups) {
    for (let i = 0; i < count; i++) {
      const number = CLIENTS.length + 1;
      const id = 'C-' + number;
      const [zone, town] = towns[((number - 13) * 13) % towns.length];
      const name = type === 'Particulier'
        ? firstNames[i % firstNames.length] + ' ' + familyNames[Math.floor(i / firstNames.length)]
        : prefixes[Math.floor(i / labels.length)] + ' ' + labels[i % labels.length];
      const [service, skill, start, end, duration, notes] = patterns[type][i % patterns[type].length];
      const team = type === 'Collectivité' || (type === 'Région' && i === 1) ? 2 : 1;
      const day = (i + Math.floor(i / 6)) % 6;
      const frequency = (i + Math.floor(i / 5)) % 5;
      const firstDay = 1 + (day + 6) % 7; // Le 1er décembre 2026 est un mardi.
      const requests = [];
      for (let d = firstDay; d <= 31; d += frequency === 0 ? 35 : frequency === 1 ? 14 : 7) {
        requests.push({ date: '2026-12-' + String(d).padStart(2, '0'), start, end, minutes: duration, finishBy: end });
      }
      const demand = requests.length * duration * team;
      const used = (2 + (number * 3) % (type === 'Particulier' ? 13 : 42)) * 60;
      // Des soldes insuffisants et épuisés permettent de tester les arbitrages.
      const remaining = number % 19 === 0 ? 0 : number % 11 === 0 ? demand - 30 : demand + (number % 4) * 60;
      CLIENTS.push(client(id, name, type, town, zone, service, skill, [6, 12, 18, 24, 36][i % 5],
        (used + remaining) / 60, used / 60, notes, {
          team, badge: type === 'Collectivité' ? 'SITE_COLLECTIF' : null,
          contract: 'CTR-' + String(number).padStart(3, '0'), period: '2026-12',
          cadence: frequency === 0 ? 'Un passage ponctuel' : frequency === 1 ? 'Un ' + dayNames[day] + ' sur deux' : 'Chaque ' + dayNames[day],
          requests,
        }));
    }
  }

  function fixedMonthMinutes(cases, id, month) {
    return cases.filter(f => f.date.slice(0, 7) === month).flatMap(f => f.fixed)
      .reduce((sum, v) => v.staff === id ? sum + minutes(v.end) - minutes(v.start) : sum, 0);
  }

  function snapshot(fixture, catalog = { profiles: PROFILES, clients: scenarioClients, cases: CASES }) {
    const weekday = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'][new Date(`${fixture.date}T00:00:00Z`).getUTCDay()];
    return {
      date: fixture.date,
      timezone: 'America/Guadeloupe',
      visits: fixture.visits,
      clients: catalog.clients.filter((client) => fixture.visits.some((entry) => entry.client === client.id)),
      profiles: catalog.profiles.map((profile) => ({
        monthlyContracts: profile.monthlyContracts, fixedMonthMinutes: fixedMonthMinutes(catalog.cases, profile.id, fixture.date.slice(0, 7)),
        id: profile.id, zones: profile.zones, skills: profile.skills, badges: profile.badges,
        start: profile.start, end: profile.end, departurePlace: profile.base, departureTime: profile.start,
        status: profile.days.includes(weekday) ? 'confirmed' : 'absent', ...fixture.timeOverrides[profile.id],
      })),
      fixed: fixture.fixed, trips: fixture.trips,
    };
  }

  const api = { ZONES, SKILLS, BADGES, CLIENTS, PROFILES, CASES, snapshot, fixedMonthMinutes };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Portfolio = api;
})(globalThis);
