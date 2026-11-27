import { buildMonth, causes } from './monthly-project.mjs';
import { fillReport, targets } from './fill-report.mjs';

const { DEMO_MONTH, TIMEZONE, QUALIFICATIONS, SCENARIOS, DATA_TABLES, toMinutes, clock, demo, plan } = Planning;
const { ZONES, SKILLS, BADGES, CLIENTS, PROFILES, CASES } = Portfolio;
const viewNames = ['mois', 'planning', 'clients', 'profiles', 'scenarios', 'data'];
const initialView = location.hash.slice(1);

const icons = {
  house: '<path d="M3 10 12 3l9 7M5.5 9v11h13V9"/><path d="M12 16.5 9.5 14a1.5 1.5 0 0 1 2.5-1.6 1.5 1.5 0 0 1 2.5 1.6Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15h2m4 0h2m-8 3h2"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 4 5v2"/>',
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-11 0v2h4v-2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 4 16 4 16 0V5M4 12v7c0 4 16 4 16 0v-7"/>',
  flask: '<path d="M9 3h6m-5 0v7L5 19a1.4 1.4 0 0 0 1.2 2h11.6a1.4 1.4 0 0 0 1.2-2l-5-9V3M7.5 15h9"/>',
  pin: '<path d="M20 10c0 5.4-8 11-8 11s-8-5.6-8-11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  right: '<path d="m9 5 7 7-7 7"/>', left: '<path d="m15 5-7 7 7 7"/>', down: '<path d="m5 9 7 7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  alert: '<path d="M10.3 4.2c.8-1.4 2.6-1.4 3.4 0l7.7 13.4c.8 1.4-.2 2.9-1.7 2.9H4.3c-1.5 0-2.5-1.5-1.7-2.9ZM12 9v4m0 3h.01"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  shield: '<path d="m12 3 8 3v5c0 4.5-3.4 7.6-8 10-4.6-2.4-8-5.5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
};

const icon = (name, css = '') => `<span class="${css}" data-icon="${name}" aria-hidden="true"></span>`;
const button = (action, label, symbol, css = '', extra = '') => `<button type="button" class="button ${css}" data-action="${action}" ${extra}>${symbol ? icon(symbol) : ''}${label}</button>`;
const pill = (label, tone) => `<span class="pill ${tone}">${label}</span>`;
const safe = (input) => String(input).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const spanTime = (start, end) => `${clock(start)}–${clock(end)}`;
const hours = (value) => `${Math.floor(value / 60)} h${value % 60 ? ` ${String(value % 60).padStart(2, '0')}` : ''}`;
const weekdays = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const months = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateLabel = (value, format = dateFormat) => format.format(new Date(`${value}T00:00:00Z`));
const emptyData = { profiles: [], assignments: [], availability: [], trips: new Map() };
const filters = { all: 'Toutes', choose: 'À choisir', retained: 'Retenues', blocked: 'À arbitrer' };
const scenarioDates = { absence: '2026-12-08', distance: '2026-12-15', qualification: '2026-12-22' };
const state = {
  view: 'planning', month: DEMO_MONTH, projects: new Map(), samples: new Map(), openDate: '', filter: 'all', editing: false,
  monthTab: 'goal', monthReason: '', monthQuery: '',
  benchmarks: { baseline: {}, large: {} }, catalog: { clients: CLIENTS, profiles: PROFILES, cases: CASES, monthlySimulation: decemberSolution }, catalogRemote: false,
  clientPage: 1, clientFilters: { query: '', type: '', zone: '' }, profileFilters: { query: '', skill: '', zone: '' }, baselineProfiles: false,
};

const main = document.querySelector('#main');
const requestDialog = document.querySelector('#request-dialog');
const reviewDialog = document.querySelector('#review-dialog');
const catalogDialog = document.querySelector('#catalog-dialog');
let toastTimer;

function hydrate(element = document) {
  for (const slot of element.querySelectorAll('[data-icon]:empty')) {
    slot.setAttribute('aria-hidden', 'true');
    slot.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[slot.dataset.icon]}</svg>`;
  }
}

function project() { return state.projects.get(state.month); }

function navigate(view) {
  state.view = view;
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  render();
  window.scrollTo(0, 0);
}

function loadScenario(id) {
  const sample = state.samples.get(id) || demo(id);
  state.month = DEMO_MONTH;
  state.projects.set(state.month, { request: sample.request, data: sample, scenario: id, selections: {}, reviewed: false });
  state.openDate = scenarioDates[id] || '';
  state.filter = 'all';
  navigate('planning');
}

function setMonth(year, month) {
  if (!Number.isInteger(year) || year < 1000 || year > 9999) return;
  state.month = `${year}-${String(month).padStart(2, '0')}`;
  state.monthReason = '';
  state.monthQuery = '';
  state.openDate = '';
  state.filter = 'all';
  render();
}

function stepMonth(amount) {
  const [year, month] = state.month.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + amount, 1));
  setMonth(target.getUTCFullYear(), target.getUTCMonth() + 1);
}

const heading = (title, description, actions = '') => `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
const metric = (title, amount, detail, symbol, tone) => `<div class="metric"><div><p>${title}</p><strong>${amount}</strong><small>${detail}</small></div>${icon(symbol, `tile-icon ${tone}`)}</div>`;
const field = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
const section = (title, description, symbol) => `<div class="card-heading">${icon(symbol, 'section-icon')}<div><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}</div></div>`;

function toolbar(current, withScenario = false) {
  const [year, month] = state.month.split('-').map(Number);
  return `<div class="toolbar">
    <div class="period">
      <button type="button" class="icon-button" data-action="previous" aria-label="Mois précédent">${icon('left')}</button>
      <div class="month-picker"><select id="period-month" aria-label="Mois">${months.map((name, i) => `<option value="${i + 1}"${month === i + 1 ? ' selected' : ''}>${name}</option>`).join('')}</select><input id="period-year" type="number" min="1000" max="9999" aria-label="Année" value="${year}"></div>
      <button type="button" class="icon-button" data-action="next" aria-label="Mois suivant">${icon('right')}</button>
    </div>
    ${withScenario ? `<label class="scenario-picker">${icon('flask')}<span>Scénario</span><select id="scenario-picker" aria-label="Scénario"><option value="" disabled ${current?.scenario ? '' : 'selected'}>Choisir un scénario</option>${SCENARIOS.map((s) => `<option value="${s.id}"${s.id === current?.scenario ? ' selected' : ''}>${s.title}</option>`).join('')}</select></label>` : `<span class="timezone">${icon('clock')} Heure de Guadeloupe</span>`}
  </div>`;
}

function contractCard(current, result) {
  const r = current?.request;
  const intro = r ? `<div class="topline"><strong>${safe(r.id)} · ${safe(r.client)}</strong>${pill(current.scenario ? 'Fictif' : 'Essai', 'neutral')}</div>
    <dl class="facts">
      ${field('Commune', safe(r.commune))}
      ${field('Récurrence', `${weekdays[r.weekday]} · ${hours(r.duration)}`)}
      ${field('Plage acceptée', spanTime(r.start, r.end))}
      ${field('Qualification requise', QUALIFICATIONS[r.qualification])}
      ${field('Volume contractuel', hours(r.contract))}
      ${field('Déjà servi ou réservé', hours(r.consumed))}
    </dl>
    <div class="balance"><span>À servir sur le contrat</span><strong>${hours(result.budget)}</strong></div>
    `
    : '<p>La commune, la plage acceptée, la qualification et le solde du contrat apparaîtront ici.</p>';
  return `<section class="panel card">${section('Contrat et demande', 'Heure de Guadeloupe · UTC−4', 'file')}${intro}</section>`;
}

function profileName(data, id) {
  const profile = data.profiles.find((item) => item.id === id);
  return safe(profile ? `${profile.firstName} ${profile.lastName}` : id);
}

function details(row, result, current) {
  const { request, data } = current;
  const rejectionList = row.rejected.length ? `<ul class="reject-list">${row.rejected.map((item) => `<li><strong>${profileName(data, item.id)}</strong> · ${safe(item.reason)}${item.closest ? ` Créneau examiné ${spanTime(item.closest.start, item.closest.end)}.` : ''}</li>`).join('')}</ul>` : '';
  if (row.options.length) {
    const availableBudget = result.remaining >= request.duration || row.chosen;
    return `<div class="options">${row.options.map((option) => {
      const picked = row.chosen?.id === option.id;
      const after = option.outbound;
      return `<div class="option${picked ? ' selected' : ''}">
        <div class="option-title"><div><strong>${profileName(data, option.id)}</strong><small>${safe(option.id)}</small></div>${pill(spanTime(option.start, option.end), picked ? 'success' : 'accent')}</div>
        <p class="qualification">${icon('check')} ${QUALIFICATIONS[option.qualification]} · disponible ${hours(request.duration)}</p>
        <p class="subtext">Après ce passage · ${hours(option.balance.total + request.duration)} sur ${hours(option.balance.max)} au plafond mensuel.</p>
        <dl class="route">
          <div><dt>${option.inbound.kind} · ${safe(option.inbound.place)} · ${clock(option.inbound.time)}</dt><dd>${option.inbound.minutes} min de trajet · ${option.inbound.margin} min de marge</dd></div>
          <div><dt>${after ? `Intervention suivante · ${safe(after.place)} · ${clock(after.time)}` : 'Intervention suivante'}</dt><dd>${after ? `${after.minutes} min de trajet · ${after.margin} min de marge` : 'Aucune intervention enregistrée'}</dd></div>
        </dl>
        ${availableBudget ? '' : '<p class="route-line subtext">Solde insuffisant pour couvrir cette date.</p>'}
        ${button('pick', picked ? 'Retirer du projet' : 'Retenir', picked ? 'close' : 'check', `small ${picked ? '' : 'subtle'}`, `data-date="${row.date}" data-profile="${safe(option.id)}" ${availableBudget ? '' : 'disabled'}`)}
      </div>`;
    }).join('')}</div>${rejectionList ? `<details class="excluded" ${row.rejected.some((item) => item.code !== 'qualification_invalid') ? 'open' : ''}><summary>Profils écartés (${row.rejected.length})</summary>${rejectionList}</details>` : ''}`;
  }
  const adjustment = row.reason?.includes('solde')
    ? 'Confirmer le solde du contrat ou arbitrer les dates à couvrir.'
    : row.reason ? 'Ajouter les disponibilités, les qualifications et les tournées de référence.'
    : row.rejected.some((item) => item.pending) ? 'Confirmer les informations manquantes avant de proposer une affectation.'
    : 'Soumettre un décalage validé par le client ou rechercher un renfort qualifié.';
  return `<div class="arbitration"><h3>${row.rejected.some((item) => item.pending) ? 'Informations à confirmer' : 'Aucune option disponible'}</h3>${row.reason ? `<p>${row.reason}</p>` : ''}${rejectionList}<p><strong>À soumettre au responsable.</strong> ${adjustment}</p></div>`;
}

function interventionPanel(current, result) {
  const title = `<div class="panel-heading"><div><h2>Interventions</h2>${current ? `<p>${result.rows.length} visites · ${hours(result.totalDemand)} demandées</p>` : ''}</div>${current ? pill(current.reviewed ? 'Revu' : 'Brouillon', current.reviewed ? 'success' : 'neutral') : ''}</div>`;
  if (!current) return `<section class="panel">${title}<div class="empty"><div class="empty-art">${icon('calendar')}</div><h3>Aucune intervention ce mois-ci</h3><p>Créez une demande ou ouvrez un scénario pour retrouver les données de démonstration.</p></div></section>`;

  const hasBudget = result.remaining >= current.request.duration;
  const category = (row) => row.chosen ? 'retained' : row.options.length && hasBudget ? 'choose' : 'blocked';
  const controls = `<div class="filters" role="group" aria-label="Filtrer les visites">${Object.entries(filters).map(([key, name]) => `<button type="button" data-action="filter" data-filter="${key}" aria-pressed="${key === state.filter}">${name}</button>`).join('')}</div>`;
  const rows = result.rows.filter((row) => state.filter === 'all' || state.filter === category(row)).map((row) => {
    const open = state.openDate === row.date;
    const pending = row.rejected.some((item) => item.pending);
    const status = row.chosen ? pill('Retenue', 'success') : row.options.length && hasBudget ? pill(`${row.options.length} option${row.options.length > 1 ? 's' : ''}`, 'accent') : pill(row.options.length ? 'Hors solde' : pending ? 'À confirmer' : 'À arbitrer', 'attention');
    const date = new Date(`${row.date}T00:00:00Z`);
    const displayTime = row.chosen ? spanTime(row.chosen.start, row.chosen.end) : spanTime(current.request.start, current.request.end);
    const description = row.chosen ? profileName(current.data, row.chosen.id) : `Plage acceptée · ${hours(current.request.duration)}`;
    return `<div class="date-row"><button class="date-summary" data-action="toggle-date" data-date="${row.date}" type="button" aria-label="${dateLabel(row.date, fullDate)} · ${displayTime} · ${description}" aria-describedby="status-${row.date}" aria-expanded="${open}" aria-controls="date-${row.date}">
      <time class="date-label" datetime="${row.date}"><span class="date-number">${String(date.getUTCDate()).padStart(2, '0')}</span><span class="date-text">${weekdays[current.request.weekday]}<small>${months[date.getUTCMonth()]}</small></span></time>
      <span class="date-visit"><strong>${displayTime}</strong><small>${description}</small></span><span class="date-status" id="status-${row.date}">${status}</span>${icon('down')}
      </button><div class="row-detail" id="date-${row.date}" ${open ? '' : 'hidden'}>${open ? details(row, result, current) : ''}</div></div>`;
  }).join('');
  return `<section class="panel date-panel">${title}${controls}${result.uncoveredDates && result.rows.some((row) => row.options.length) ? `<p class="panel-note">Le solde permet de retenir ${Math.floor(result.budget / current.request.duration)} intervention(s) au maximum. Priorisez les dates à couvrir.</p>` : ''}${rows || '<p class="no-results">Aucune visite pour ce filtre.</p>'}</section>`;
}

function planningView() {
  const current = project();
  const result = plan(current?.request, current?.data, current?.selections);
  const scenario = SCENARIOS.find((s) => s.id === current?.scenario);
  const arbitrations = Math.max(result.blocked, result.uncoveredDates);
  const subtext = current?.reviewed ? 'Validé pour cette session.' : current ? `${result.undecided} ${result.undecided === 1 ? 'visite avec une option' : 'visites avec des options'} à choisir${result.overflow ? ` · ${hours(result.overflow)} hors de cette récurrence` : ''}.` : 'Disponible après la création d’une demande.';
  const description = current ? `${QUALIFICATIONS[current.request.qualification]} · ${safe(current.request.commune)}` : 'Interventions à domicile en Guadeloupe';
  return `${heading('Planning mensuel', description, button(current ? 'edit-request' : 'new-request', current ? 'Modifier la demande' : 'Nouvelle demande', current ? 'file' : 'plus', current ? '' : 'primary'))}
    ${toolbar(current, true)}
    <div class="metrics" aria-label="Bilan du mois">
      ${metric('Heures couvertes', hours(result.covered), 'Créneaux retenus', 'check', 'success')}
      ${metric('Heures restantes', hours(result.remaining), 'Sur le contrat', 'clock', 'accent')}
      ${metric('À arbitrer', arbitrations, 'Visites', 'alert', 'attention')}
    </div>
    <div class="grid">
      <div class="stack">${interventionPanel(current, result)}
      <section class="panel review-strip"><div><strong>Projet de planning</strong><p>${subtext}</p></div>${button('review', current?.reviewed ? 'Voir le projet revu' : 'Revoir le projet', 'shield', 'primary', current ? '' : 'disabled')}</section></div>
      <div class="stack side">${contractCard(current, result)}${scenario && scenario.id !== 'reference' ? `<div class="scenario-note">${icon('info')}<p>${scenario.description}</p></div>` : ''}</div>
    </div>`;
}

const clientTypes = { Particulier: 'violet', Association: 'green', Collectivité: 'peach', Région: 'blue' };

function directoryToolbar(kind) {
  const isClient = kind === 'clients';
  const filters = isClient ? state.clientFilters : state.profileFilters;
  const options = isClient ? Object.keys(clientTypes).map((type) => [type, type]) : Object.entries(SKILLS);
  const picker = (name, label, values) => `<select aria-label="${label}" data-directory="${kind}" data-field="${name}"><option value="">${label}</option>${values.map(([value, title]) => `<option value="${safe(value)}"${filters[name] === value ? ' selected' : ''}>${safe(title)}</option>`).join('')}</select>`;
  return `<div class="directory-toolbar">
    <label class="directory-search">${icon('search')}<input type="search" data-directory="${kind}" data-field="query" value="${safe(filters.query)}" aria-label="${isClient ? 'Rechercher un client' : 'Rechercher un intervenant'}" placeholder="${isClient ? 'Nom, code, commune ou prestation' : 'Nom, code, commune ou expertise'}"></label>
    ${picker(isClient ? 'type' : 'skill', isClient ? 'Tous les types' : 'Toutes les expertises', options)}
    ${picker('zone', 'Toutes les zones', Object.entries(ZONES))}
  </div>`;
}

const normalized = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const includesQuery = (value, query) => normalized(value).includes(normalized(query.trim()));

function clientCards() {
  const { query, type, zone } = state.clientFilters;
  const matching = state.catalog.clients.filter((client) => (!type || client.type === type) && (!zone || client.zone === zone) && includesQuery(`${client.name} ${client.id} ${client.contract || ''} ${client.commune} ${client.service}`, query));
  const pageSize = 12;
  const pages = Math.ceil(matching.length / pageSize);
  const page = Math.min(state.clientPage, pages || 1);
  const start = (page - 1) * pageSize;
  const pagination = pages > 1 ? `<label class="client-pagination">Page <select data-client-page aria-label="Page des dossiers">${Array.from({ length: pages }, (_, i) => `<option value="${i + 1}" ${i + 1 === page ? 'selected' : ''}>${i + 1}</option>`).join('')}</select> sur ${pages}</label>` : '';
  return `<div class="client-list-heading"><p class="directory-count" role="status">${matching.length} ${matching.length === 1 ? 'dossier' : 'dossiers'} sur ${state.catalog.clients.length}</p>${pagination}</div>
    <div class="directory-grid">${matching.slice(start, start + pageSize).map((client) => {
      const usedPercent = Math.round(client.used / client.total * 100);
      return `<section class="panel card directory-card">
        <div class="directory-card-top"><span class="directory-mark ${clientTypes[client.type]}">${icon(client.type === 'Particulier' ? 'house' : 'briefcase')}</span>${pill(safe(client.type), 'neutral')}</div>
        <h2>${safe(client.name)}</h2><p class="directory-location">${icon('pin')}${safe(client.commune)} · ${safe(client.id)}</p>
        <p class="client-service">${safe(client.service)}</p>
        <div class="portfolio-balance"><span>${hours(client.total - client.used)} restantes</span><span>${hours(client.total)} au contrat</span></div>
        <progress max="100" value="${usedPercent}" aria-label="Volume du contrat déjà servi ou réservé"></progress>
        ${button('open-client', 'Ouvrir le dossier', 'right', 'small full', `data-client="${safe(client.id)}"`)}
      </section>`;
    }).join('')}</div>${matching.length ? '' : '<p class="panel card">Aucun client ne correspond aux filtres.</p>'}`;
}

function clientsView() {
  return `${heading('Clients', 'Dossiers fictifs de particuliers, d’associations, de collectivités et de programmes régionaux en Guadeloupe.')}
    ${directoryToolbar('clients')}<div id="directory-results">${clientCards()}</div>`;
}

function hoursCard(balance) {
  if (!balance) return '<p class="catalog-note">Contrat horaire ou cumul à confirmer pour ce mois.</p>';
  return `<section class="staff-hours"><h3>Contrat horaire</h3><dl class="facts">
    ${field('Objectif du mois', hours(balance.target))}${field('Plafond du mois', hours(balance.max))}
    ${field('Déjà engagé', hours(balance.booked))}${field('Proposé dans le projet', hours(balance.proposed))}
    ${field('Reste pour atteindre l’objectif', hours(Math.max(0, balance.target - balance.total)))}
    ${field(balance.remaining < 0 ? 'Dépassement existant' : 'Disponible avant plafond', hours(Math.abs(balance.remaining)))}</dl></section>`;
}

let projectionCache;
function generalPlan() {
  if (projectionCache?.catalog !== state.catalog || projectionCache.month !== state.month) {
    projectionCache = { catalog: state.catalog, ...buildMonth(state.catalog, state.month) };
  }
  return projectionCache;
}

const percentage=(part,whole)=>whole ? (100*part/whole).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %' : '—';
function adviceFor(result) {
  return result.advice ||= fillReport(state.catalog,result);
}
function personBlockers(p,extra) {
  const review=p.openReview;
  if(!review) return '';
  const counts=Object.entries(review.blockers).sort((a,b)=>b[1]-a[1]);
  const reason=counts.map(([k,n])=>safe(causes[k][0])+' ('+n+')').join(' · ');
  return `<details class="profile-availability"><summary>Pourquoi des heures restent libres</summary><p>${review.inZone} visites ouvertes dans les secteurs déclarés, dont ${review.withSkill} compatibles avec la qualification et l’expérience.</p>
    <p>${reason || 'Rechercher dans ce secteur une demande correspondant aux compétences vérifiées de cet intervenant.'}</p>
    ${extra.length ? `<p><strong>À soumettre dans la simulation combinée avec l’équipe actuelle</strong></p><ul>${extra.map(({job:j,actions})=>`<li>${dateLabel(j.date)} · ${safe(j.client.id)} · ${spanTime(j.assignment.start,j.assignment.end)} · ${safe(actions.join(' '))}</li>`).join('')}</ul>` : ''}</details>`;
}
function goalResults(r) {
  if(!r.jobs.length) return '<p class="panel card">Les indicateurs seront disponibles avec les demandes du mois.</p>';
  const a=adviceFor(r), b=a.balances;
  const blocks=r.open.reduce((m,j)=>m.set(j.reason,(m.get(j.reason)||0)+1),new Map());
  const recommended=['team','activation','package','area','reserve','both','time','shift'];
  return `<section class="panel card"><h2>Écart à 100 %</h2><p>${r.open.length} visites représentent ${hours(r.openMinutes)} à couvrir. ${a.capacityGap===null ? 'Les plafonds individuels restent à compléter.' : `Les intervenants disposent encore de ${hours(b.room)} avant leurs plafonds. Il manque au minimum <strong>${hours(a.capacityGap)}</strong> de capacité pour servir toute la demande.`}</p>
    <p><strong>${r.staff.filter(p=>p.proposed>0).length} intervenants sur ${r.staff.length}</strong> reçoivent au moins une nouvelle visite.${a.maxPlaced!=null ? ' Le maximum vérifié est de '+a.maxPlaced+' avec les secteurs et plages actuels.' : ''}</p>
    ${a.unfunded ? `<p>Les soldes de certains contrats clients laissent également ${hours(a.unfunded)} de demande à financer. Cet écart peut concerner les mêmes visites.</p>`:''}
    ${a.minStaffDeficit!=null ? `<p>Même en donnant la priorité aux heures des salariés et en réorganisant toutes les visites, le meilleur calcul laisse <strong>${hours(a.minStaffDeficit)}</strong> à atteindre sur leurs objectifs actuels.</p>`:''}
    <details><summary>Motifs principaux des ${r.open.length} visites ouvertes</summary><ul>${[...blocks].sort((a,b)=>b[1]-a[1]).map(([key,n])=>`<li>${safe(causes[key][0])} · ${n}</li>`).join('')}</ul></details></section>
    ${a.variants.length ? `<h2 class="suite-title">Ajustements à soumettre au responsable</h2><p class="subtext">Chaque simulation part des mêmes ${r.covered.length} visites proposées, aux horaires et avec les intervenants du brouillon. Comparez les gains séparément.</p>
    <div class="subgrid">${[...a.variants].sort((x,y)=>recommended.indexOf(x.kind)-recommended.indexOf(y.kind)).map(v=>`<section class="panel card"><h3>${safe(v.title)}</h3>
    <p><strong>+${v.extra.length} visites · ${percentage(v.count,r.jobs.length)} de couverture</strong></p><p>${safe(v.condition)}</p>
    <p>${v.count} visites proposées · ${v.open} à couvrir. ${v.placed} des ${r.staff.length} intervenants actuels reçoivent une nouvelle visite. Écart restant aux objectifs individuels · ${hours(v.deficit)}.</p>
    ${v.kind==='team' && v.unplaced.length ? `<details><summary>Les ${v.unplaced.length} intervenants sans nouvelle visite dans cette simulation</summary><ul class="catalog-slots">${v.unplaced.map(p=>`<li><strong>${safe(p.id)} · ${safe(p.name)}</strong><span>${hours(p.deficit)} à placer</span>${personBlockers(p,[])}</li>`).join('')}</ul></details>` : ''}
    ${v.extra.length ? `<details><summary>Voir les ${v.extra.length} visites et les accords à obtenir</summary><ul class="catalog-slots">${v.extra.map(({job:j,actions})=>`<li><strong>${dateLabel(j.date)} · ${safe(j.client.id)} · ${safe(j.client.commune)}</strong><span>${safe(j.client.service)} · ${spanTime(j.assignment.start,j.assignment.end)} · ${safe(j.assignment.staff.join(' + '))}</span><span>${safe(actions.join(' '))}</span></li>`).join('')}</ul></details>` : '<p>Aucun gain avec cet ajustement seul.</p>'}</section>`).join('')}</div>` : ''}
    ${a.needs.length ? `<section class="panel card"><h2>Besoins ouverts les plus importants en heures</h2><ul class="catalog-slots">${a.needs.slice(0,5).map(n=>`<li><strong>${safe(ZONES[n.zone])} · ${safe(SKILLS[n.skill])}</strong><span>${n.count} visites · ${hours(n.minutes)} demandées</span></li>`).join('')}</ul></section>` : ''}`;
}

function monthResults(result) {
  if(state.monthTab==='goal') return goalResults(result);
  if (state.monthTab === 'staff') {
    const additions=adviceFor(result).variants.find(v=>v.kind==='team')?.extra || [];
    const balances = result.staff.filter(p => p.deficit !== undefined);
    const teamBalance = balances.length ? `<p class="directory-count">Après propositions · ${hours(balances.reduce((s,p)=>s+p.deficit,0))} pour atteindre les objectifs individuels · ${hours(balances.reduce((s,p)=>s+p.remaining,0))} de marge cumulée avant les plafonds.</p>` : '';
    return `${teamBalance}<div class="month-people">${result.staff.map(p => `<section class="panel card"><div class="topline"><strong>${safe(p.name)}</strong><small>${safe(p.id)}</small></div>
      ${p.deficit === undefined ? '<p>Contrat horaire à confirmer.</p>' : `<p class="month-deficit">${hours(p.deficit)} <small>pour atteindre l’objectif</small></p><dl class="facts">
      ${field('Objectif / plafond',hours(p.target)+' / '+hours(p.max))}${field('Déjà engagé',hours(p.booked))}${field('Propositions du mois',hours(p.proposed))}
      ${field('Total après projet',hours(p.total))}${field('Marge avant plafond',hours(p.remaining))}</dl>${personBlockers(p,additions.filter(x=>x.job.assignment.staff.includes(p.id)))}`}</section>`).join('')}</div>`;
  }
  const isOpen = state.monthTab === 'open';
  const visits = (isOpen ? result.open : result.covered).filter(j =>
    (!isOpen || !state.monthReason || j.reason === state.monthReason) &&
    includesQuery([j.client.id,j.client.name,j.client.commune,j.client.service,j.date,...(j.assignment?.staff || [])].join(' '),state.monthQuery));
  const dates = new Map();
  for (const visit of visits) {
    if (!dates.has(visit.date)) dates.set(visit.date, []);
    dates.get(visit.date).push(visit);
  }
  return `<p class="directory-count" role="status">${visits.length} visite(s)</p>${[...dates].map(([date,rows])=>`<details class="panel month-day" ${!isOpen || dates.size===1 ? 'open' : ''}><summary>${safe(dateLabel(date,fullDate))} <small>${rows.length} visite(s)</small></summary>
    <ul class="catalog-slots">${rows.map(j=>`<li><strong>${safe(j.client.id)} · ${safe(j.client.name)}</strong><span>${safe(j.client.service)} · ${safe(j.client.commune)}</span>
      <span>${j.assignment ? spanTime(j.assignment.start,j.assignment.end) : 'Plage '+spanTime(j.from,j.endWindow)} · ${hours(j.duration)}${j.client.team>1 ? ' × '+j.client.team+' personnes' : ''}${j.until < j.endWindow ? ' · fin impérative '+clock(j.until) : ''}</span>
      <span>${safe(SKILLS[j.client.skill])} · ${j.client.months} mois d’expérience requis</span>
      ${j.assignment ? `<strong>${safe(j.assignment.staff.join(' + '))}</strong>` : `<strong>${safe(causes[j.reason][0])}</strong><span>${safe(causes[j.reason][1])}${j.detail ? ' '+safe(j.detail) : ''}</span>`}
      ${j.legs ? `<details><summary>Trajets simulés</summary>${j.legs.map(l=>`<p>${safe(l.id)} · depuis ${safe(l.from)} en ${l.inbound} min (marge ${l.inMargin} min)${l.next ? ' · vers '+safe(l.next)+' en '+l.outbound+' min (marge '+l.outMargin+' min)' : ''}</p>`).join('')}</details>` : ''}
      </li>`).join('')}</ul></details>`).join('')}`;
}

function monthView() {
  const r = generalPlan();
  const tabs = [['goal','Objectif 100 %'],['open','À couvrir',r.open.length],['covered','Proposées',r.covered.length],['staff','Intervenants',r.staff.length]];
  const balance=targets(r.staff);
  const isOpen = state.monthTab==='open';
  const counts = r.open.reduce((m,j)=>m.set(j.reason,(m.get(j.reason)||0)+1),new Map());
  const routeDates = new Set(state.catalog.cases.filter(f => f.date.startsWith(state.month+'-') && f.trips.length).map(f=>f.date)).size;
  return `${heading('Projet de planning mensuel','Brouillon à valider · '+state.catalog.clients.length+' clients fictifs · '+r.staff.length+' intervenants',button('single-request','Essai sur une demande','calendar'))}
    ${toolbar(project())}
    ${r.jobs.length ? `<div class="metrics">${metric('Demandées',hours(r.demand),r.jobs.length+' visites','calendar','accent')}${metric('Proposées',hours(r.coveredMinutes),r.covered.length+' visites','check','success')}${metric('À couvrir',hours(r.openMinutes),r.open.length+' visites','alert','attention')}</div>
    <p class="subtext">${r.simulation ? `Disponibilités, engagements et trajets fictifs sur les 31 jours de décembre. ${r.upperBound===r.covered.length ? 'Maximum vérifié de '+r.covered.length+' visites, contre 10 dans le premier essai.' : 'Projet recalculé avec les données du catalogue.'} Les traversées comprennent un temps de transfert simulé.` : 'Trajets point à point documentés sur '+routeDates+' journées.'} Volumes en heures-intervenant, binômes compris. Les nouvelles visites consomment leur durée d’intervention.</p>` : '<p class="panel card">Aucune demande datée dans le catalogue pour ce mois.</p>'}
    ${r.jobs.length ? `<div class="metrics">${metric('Visites couvertes',percentage(r.covered.length,r.jobs.length),r.covered.length+' sur '+r.jobs.length,'calendar','accent')}${metric('Objectifs horaires atteints',balance.complete?percentage(balance.goal-balance.deficit,balance.goal):'—','Heures engagées et proposées, limitées à l’objectif de chacun','clock','success')}${metric('Salariés à leur objectif',balance.met+' / '+r.staff.length,hours(balance.deficit)+' à placer','users','attention')}</div>` : ''}
    <div class="filters month-tabs" aria-label="Contenu du projet">${tabs.map(([key,label,n])=>`<button type="button" data-action="month-tab" data-tab="${key}" aria-pressed="${key===state.monthTab}">${label}${n===undefined?'':' ('+n+')'}</button>`).join('')}</div>
    ${['staff','goal'].includes(state.monthTab) ? '' : `<div class="directory-toolbar"><label class="directory-search">${icon('search')}<input type="search" id="month-query" aria-label="Rechercher dans les visites" placeholder="Code, commune ou date" value="${safe(state.monthQuery)}"></label>
    ${isOpen ? `<select id="month-reason" aria-label="Motif principal"><option value="">Tous les motifs</option>${[...counts].sort((a,b)=>b[1]-a[1]).map(([key,n])=>`<option value="${key}" ${key===state.monthReason?'selected':''}>${safe(causes[key][0])} (${n})</option>`).join('')}</select>` : ''}</div>`}
    <div id="month-results">${monthResults(r)}</div>`;
}

function profileCards() {
  const monthly = generalPlan();
  const { query, skill, zone } = state.profileFilters;
  const matching = state.catalog.profiles.filter((person) => (!skill || person.skills.some(({ code }) => code === skill)) && (!zone || person.zones.includes(zone)) && includesQuery(`${person.id} ${person.name} ${person.commune} ${person.skills.map(({ code }) => SKILLS[code]).join(' ')}`, query));
  return `<p class="directory-count" role="status">${matching.length} ${matching.length === 1 ? 'profil' : 'profils'} sur ${state.catalog.profiles.length}</p>
    <div class="directory-grid">${matching.map((person) => {
      const initials = person.name.split(' ').map((part) => part[0]).slice(0, 2).join('');
      const tone = ['violet', 'blue', 'peach'][Number(person.id.slice(-2)) % 3];
      return `<section class="panel card profile-card directory-card">
        <div class="profile-title"><span class="avatar ${tone}" aria-hidden="true">${safe(initials)}</span><div><h2>${safe(person.name)}</h2><p>${safe(person.id)} · ${safe(person.commune)}</p></div></div>
        ${hoursCard(Planning.monthBalance(person, state.month, Portfolio.fixedMonthMinutes(state.catalog.cases, person.id, state.month), monthly.staff.find(p => p.id === person.id).proposed))}
        <ul class="skills-list" aria-label="Expertises">${person.skills.map(({ code, months, validTo }) => `<li>${icon('check')}<span>${safe(SKILLS[code])}<small>${months} mois d’expérience${validTo ? ` · justificatif valable jusqu’au ${dateLabel(validTo)}` : ''}</small></span></li>`).join('')}</ul>
        <p class="directory-location">${icon('pin')}${person.zones.map((key) => safe(ZONES[key])).join(' · ')}</p>
        <p class="directory-location">${icon('clock')}${safe(person.days.join(' · '))} &nbsp; ${safe(person.start)}–${safe(person.end)}</p>
        ${person.badges.length ? `<p class="directory-location">${icon('shield')}${person.badges.map((badge) => safe(BADGES[badge])).join(' · ')}</p>` : ''}
        ${monthly.simulation ? `<details class="profile-availability"><summary>Agenda fictif des 31 jours</summary><dl class="facts profile-dates">${[...monthly.simulation].map(([date,day])=>{
          const w=day.windows.get(person.id);
          const booked=day.fixed.filter(v=>v.staff===person.id).map(v=>v.start+'–'+v.end+' · '+safe(v.place));
          const free=w.status==='confirmed' ? w.start+'–'+w.end+' · départ '+w.departureTime : 'Indisponible pour une nouvelle visite';
          return field(dateLabel(date),free+(booked.length?'<br>Déjà engagé · '+booked.join(', '):''));
        }).join('')}</dl></details>` : ''}
        <details class="profile-availability"><summary>Disponibilité aux dates des essais de référence</summary><dl class="facts profile-dates">${state.catalog.cases.map((fixture) => {
          const day = dateLabel(fixture.date, fullDate).slice(0, 3);
          const status = fixture.timeOverrides[person.id]?.status || (person.days.some((name) => name.toLowerCase() === day) ? 'confirmed' : 'absent');
          const value = status === 'confirmed' ? `${person.start}–${person.end}` : status === 'unknown' ? pill('À confirmer', 'attention') : pill('Indisponible', 'neutral');
          return field(dateLabel(fixture.date), value);
        }).join('')}</dl></details>
      </section>`;
    }).join('')}</div>${matching.length ? '' : '<p class="panel card">Aucun intervenant ne correspond aux filtres.</p>'}`;
}

function profilesView() {
  if (state.baselineProfiles) return baselineProfilesView();
  return `${heading('Intervenants', 'Profils fictifs pour les essais. Filtrez par compétence ou zone d’intervention.', button('toggle-profile-mode', '3 profils de référence', 'users'))}
    ${toolbar(project())}<p class="subtext">Les heures proposées proviennent du projet de planning mensuel. Les contrats et les heures engagées sont fictifs.</p>${directoryToolbar('profiles')}<div id="directory-results">${profileCards()}</div>`;
}

function showCatalogDialog(title, content) {
  if (catalogDialog.open) catalogDialog.close();
  catalogDialog.innerHTML = `<div class="dialog-heading"><h2 id="catalog-title">${safe(title)}</h2><button type="button" class="icon-button" data-action="close-dialog" aria-label="Fermer">${icon('close')}</button></div><div class="dialog-content catalog-detail">${content}</div><div class="dialog-actions">${button('close-dialog', 'Fermer', '')}</div>`;
  hydrate(catalogDialog);
  catalogDialog.showModal();
}

function openClient(id) {
  const c = state.catalog.clients.find((client) => client.id === id);
  if (!c) return;
  const slots = state.catalog.cases.flatMap((fixture) => fixture.visits.filter((visit) => visit.client === id).map((visit) => ({ ...visit, fixture })));
  const requests = c.requests || slots.map((s) => ({ ...s, date: s.fixture.date, minutes: toMinutes(s.end) - toMinutes(s.start) }));
  const requestedMinutes = requests.reduce((sum, r) => sum + r.minutes * c.team, 0);
  const deficit = Math.max(0, requestedMinutes - (c.total - c.used));
  showCatalogDialog(c.name, `<p class="subtext">Dossier fictif · ${safe(c.id)} · ${safe(c.type)}</p><h3>${safe(c.service)}</h3>
    <dl class="facts">${field('Contrat', safe(c.contract || c.id))}${field('Période', safe(c.period || DEMO_MONTH))}${field('Site d’intervention', safe(c.commune) + ' · ' + safe(c.id))}${field('Secteur', safe(ZONES[c.zone]))}${field('Fréquence', safe(c.cadence || 'Dates du scénario'))}</dl>
    <dl class="facts">${field('Volume au contrat', hours(c.total))}${field('Déjà servi ou réservé', hours(c.used))}${field('Solde restant', hours(c.total - c.used))}${field('Expertise requise', safe(SKILLS[c.skill]))}${field('Expérience minimale', `${c.months} mois`)}${field('Équipe requise', `${c.team} ${c.team === 1 ? 'personne' : 'personnes simultanément'}`)}${c.badge ? field('Accès', safe(BADGES[c.badge])) : ''}</dl>
    <p class="catalog-note">${safe(c.notes)}</p><h3>Passages demandés</h3>
    <p>${hours(requestedMinutes)} en heures-intervenant${deficit ? ` · <strong>${hours(deficit)} au-delà du solde, à arbitrer</strong>` : ''}.</p>
    <ul class="catalog-slots">${requests.map((r) => {
      const slot = slots.find((s) => s.fixture.date === r.date && s.start === r.start);
      return `<li><strong>${dateLabel(r.date, fullDate)}</strong><span>Plage acceptée ${safe(r.start)}–${safe(r.end)} · durée ${hours(r.minutes)}</span>${r.finishBy ? `<span>Fin impérative à ${safe(r.finishBy)}</span>` : ''}${slot ? button('open-scale-case', 'Voir le scénario', 'right', 'small', `data-case-id="${safe(slot.fixture.id)}"`) : ''}</li>`;
    }).join('')}</ul>`);
}

function openScaleCase(id) {
  const fixture = state.catalog.cases.find((entry) => entry.id === id);
  if (!fixture) return;
  showCatalogDialog(fixture.title, `<p class="subtext">${dateLabel(fixture.date, fullDate)} · ${state.catalog.profiles.length} profils évalués · Heure de Guadeloupe</p><p>${safe(fixture.description)}</p>
    <ul class="catalog-slots">${fixture.visits.map((visit) => {
      const c = state.catalog.clients.find((client) => client.id === visit.client);
      return `<li><strong>${safe(visit.id)} · ${safe(c.name)}</strong><span>${safe(c.commune)} · ${visit.start}–${visit.end}${visit.finishBy ? ` · fin impérative ${visit.finishBy}` : ''}</span><span>${safe(SKILLS[c.skill])} · ${c.months} mois d’expérience${c.team > 1 ? ` · équipe de ${c.team}` : ''}</span>${button('open-client', 'Consulter le contrat', 'right', 'small', `data-client="${safe(c.id)}"`)}</li>`;
    }).join('')}</ul>`);
}

function baselineProfilesView() {
  const current = project();
  const retained = current ? plan(current.request, current.data, current.selections).rows.flatMap(row => row.chosen ? [row.chosen] : []) : [];
  return `${heading('Profils de référence', 'Trois profils utilisés dans les premiers essais du planning mensuel.', button('toggle-profile-mode', 'Voir les 40 profils', 'users'))}
    ${toolbar(current)}
    ${current?.data.profiles.length ? `<div class="profile-grid">${current.data.profiles.map((profile) => `<section class="panel card profile-card">
      <div class="profile-title"><span class="avatar ${safe(profile.tone)}" aria-hidden="true">${safe(profile.firstName[0] + profile.lastName[0])}</span><div><h2>${profileName(current.data, profile.id)}</h2><p>${safe(profile.id)} · Profil fictif</p></div></div>
      ${hoursCard(Planning.monthBalance(profile, state.month, Planning.monthlyMinutes(current.data.assignments, profile.id, state.month), retained.filter(v => v.id === profile.id).length * current.request.duration))}
      <ul class="skills-list" aria-label="Expertises">${profile.qualifications.map((item) => `<li>${icon('check')}<span>${QUALIFICATIONS[item.code]}${item.until ? `<small>Justificatif valable jusqu’au ${dateLabel(item.until, fullDate)}</small>` : ''}</span></li>`).join('')}</ul>
      <details class="profile-availability"><summary>Disponibilités du mois</summary><dl class="facts profile-dates">${current.data.availability.filter((item) => item.id === profile.id).map((day) => field(dateLabel(day.date), day.status === 'available' ? spanTime(day.start, day.end) : day.status === 'unknown' ? pill('À confirmer', 'attention') : pill('Indisponible', 'attention'))).join('')}</dl></details>
    </section>`).join('')}</div>` : `<section class="panel empty"><div class="empty-art">${icon('users')}</div><h3>Aucun profil pour ce mois</h3><p>Chargez l’exemple pour consulter les profils et les horaires fictifs.</p>${button('scenario', 'Charger l’exemple', 'flask', 'primary', 'data-scenario="reference"')}</section>`}`;
}

function dataView() {
  const source = state.samples.size ? 'Jeu fictif chargé depuis Supabase' : 'Jeu fictif intégré à la maquette';
  return `${heading('Données', 'Préparez les extraits nécessaires à un essai avec les données du logiciel métier.')}
    <section class="panel card data-entry">${section('Source de démonstration', source, 'database')}<p>Pour le prochain essai métier, utilisez des codes client, intervenant et lieu. Indiquez la qualification requise et exprimez les horaires dans le fuseau ${TIMEZONE}.</p></section>
    <section class="panel card data-entry">${section('Portefeuille élargi', state.catalogRemote ? 'Dossiers et profils chargés depuis Supabase' : 'Dossiers et profils intégrés à la maquette', 'briefcase')}<p>${state.catalog.clients.length} clients fictifs et ${state.catalog.profiles.length} intervenants. Les durées de trajet des scénarios sont simulées.</p></section>
    ${DATA_TABLES.map(([label, headers, example]) => `<section class="panel card data-entry"><h2>${label}</h2><p>En-têtes proposés</p><pre>${safe(headers)}</pre><p>Exemple fictif</p><pre>${safe(example)}</pre></section>`).join('')}`;
}

function scenarioView() {
  return `${heading('Scénarios d’essai', 'Comparez les propositions d’Astra aux contrôles du moteur sur les cas fictifs.')}
    <section aria-labelledby="suite-scale"><h2 class="suite-title" id="suite-scale">Essais avec 40 intervenants</h2>
      <div class="subgrid">${state.catalog.cases.map((fixture) => `<section class="panel card">${section(safe(fixture.title), `${dateLabel(fixture.date)} · ${fixture.visits.length} missions`, 'flask')}<p>${safe(fixture.description)}</p>${button('open-scale-case', 'Voir les missions', 'right', 'small full', `data-case-id="${safe(fixture.id)}"`)}</section>`).join('')}</div>${benchmarkPanel('large')}</section>
    <section aria-labelledby="suite-baseline" class="baseline-suite"><h2 class="suite-title" id="suite-baseline">Essais de référence avec 3 intervenants</h2>
      <div class="subgrid">${SCENARIOS.map((scenario, i) => `<section class="panel card">${section(scenario.title, `Essai ${i + 1}`, 'flask')}<p>${scenario.description}</p>${button('scenario', 'Ouvrir le scénario', 'right', 'small full', `data-scenario="${scenario.id}"`)}</section>`).join('')}</div>${benchmarkPanel('baseline')}</section>`;
}

const issueLabels = {
  retrieval: 'Règle non retrouvée', omission: 'Oubli', missed_option: 'Option valide écartée',
  evidence: 'Justification manquante ou erronée', error: 'Erreur',
  invalid_option: 'Option incompatible', invalid_assignment: 'Affectation incompatible',
};

function scaleIssueDetail(issue, result) {
  if (issue.code !== 'report' || issue.detail !== 'Questions ciblées omises, ajoutées ou en double.') return issue.detail;
  const expected = new Set(result.checks.map(({ id }) => id));
  const received = result.answer.checks.map(({ id }) => id);
  const unexpected = received.filter((id) => !expected.has(id));
  if (expected.size + unexpected.length !== received.length || ![...expected].every((id) => received.includes(id))) return issue.detail;
  return `${unexpected.length === 1 ? 'Ligne de diagnostic supplémentaire' : 'Lignes de diagnostic supplémentaires'} · ${unexpected.join(', ')}`;
}

function benchmarkPanel(suite) {
  const isLarge = suite === 'large';
  const { running, error, report } = state.benchmarks[suite];
  const occupied = Object.values(state.benchmarks).some((entry) => entry.running);
  const status = running ? 'Analyse en cours. Le traitement peut prendre une à deux minutes.' : error || '';
  const results = report?.results.map((result) => {
    const title = safe(result.title);
    if (result.error) return `<section class="bench-case"><h3>${title}</h3><p>${safe(result.error)}</p></section>`;
    if (isLarge) return `<section class="bench-case"><h3>${title}</h3>
      <p>${result.correctDecisions}/${result.decisionCount} contrôles ciblés corrects · ${hours(result.covered)} sur ${hours(result.expectedCovered)} réalisables · ${result.optimal ? 'Planning conforme et optimal' : result.eligibleDraft ? 'Planning admissible à améliorer' : 'Planning incompatible'}</p>
      ${result.issues.length ? `<ul>${result.issues.map((issue) => `<li>${issue.visitId ? `<strong>${safe(issue.visitId)} · </strong>` : ''}${safe(scaleIssueDetail(issue, result))}</li>`).join('')}</ul>` : ''}
      ${result.checks.some((check) => !check.correct) ? `<ul>${result.checks.filter((check) => !check.correct).map((check) => `<li><strong>${safe(check.question)}</strong><span>${safe(check.result?.detail || 'Réponse absente.')}</span></li>`).join('')}</ul>` : ''}
      ${result.missingRules.length ? `<p>Règles non retrouvées par le RAG · ${result.missingRules.map(safe).join(', ')}</p>` : ''}
      <details><summary>Propositions et visites à arbitrer</summary><ul>${result.answer.assignments.map(({ visitId, staffIds }) => `<li><strong>${safe(visitId)}</strong> · ${staffIds.map(safe).join(', ')}</li>`).join('')}${result.answer.unassigned.map(({ visitId, detail }) => `<li><strong>${safe(visitId)} · À arbitrer</strong><span>${safe(detail)}</span></li>`).join('')}</ul></details>
    </section>`;
    return `<section class="bench-case"><h3>${title}</h3>
      <p>${result.correctDecisions}/${result.decisionCount} décisions correctes · ${hours(result.covered)} couvertes sur ${hours(result.expectedCovered)} possibles · ${Math.round(result.durationMs / 1000)} s</p>
      ${result.issues.length ? `<ul>${result.issues.map((issue) => `<li><strong>${issueLabels[issue.kind]} · ${safe(issue.rule)}</strong>${issue.date ? ` · ${safe(issue.date)}` : ''}${issue.person ? ` · ${safe(issue.person)}` : ''}<span>${safe(issue.message)}</span></li>`).join('')}</ul>` : '<p>Aucun écart relevé sur les contrôles de ce scénario.</p>'}
      <details><summary>Règles transmises par le RAG</summary><ul>${result.sources.map((source) => `<li>${safe(source.id)} · ${safe(source.title)}</li>`).join('')}</ul></details>
    </section>`;
  }).join('') || '';
  return `<section class="panel card benchmark-panel" aria-labelledby="benchmark-${suite}" aria-busy="${Boolean(running)}">
    <div class="bench-heading"><div><h2 id="benchmark-${suite}">Évaluation de GPT‑6.2 Astra</h2><p>${isLarge ? 'Le solveur vérifie les tournées, la couverture et la priorité sur l’ensemble des missions de chaque journée.' : 'Le résultat distingue les décisions, les justifications et les règles retrouvées.'}</p></div>
    ${button('run-benchmark', running ? 'Analyse en cours…' : isLarge ? 'Tester les 40 intervenants' : 'Évaluer les 4 scénarios de référence', 'flask', 'primary', `data-suite="${suite}" ${occupied ? 'disabled' : ''}`)}</div>
    ${status ? `<p class="bench-status" role="status">${safe(status)}</p>` : ''}
    ${isLarge && report && report.clientCount !== state.catalog.clients.length ? `<p class="bench-status">Résultats historiques du jeu de ${safe(report.clientCount)} dossiers.</p>` : ''}
    ${results}${report ? button('download-benchmark', 'Télécharger le rapport JSON', 'file', 'small', `data-suite="${suite}"`) : ''}</section>`;
}

async function runAstraBenchmark(suite) {
  if (Object.values(state.benchmarks).some((entry) => entry.running)) return;
  state.benchmarks[suite] = { running: true, report: state.benchmarks[suite].report };
  render();
  try {
    const response = await fetch(`/api/astra-benchmark${suite === 'large' ? '?suite=large' : ''}`, { method: 'POST', headers: { 'X-Coordination-Action': 'astra-benchmark' } });
    const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : {};
    if (response.ok && Array.isArray(data.results)) state.benchmarks[suite] = { report: data };
    else state.benchmarks[suite].error = data.error === 'openai_key_missing' ? 'Évaluation en attente de la configuration OpenAI dans l’aperçu Vercel.' : data.detail || 'Évaluation disponible dans l’aperçu Vercel authentifié.';
  } catch {
    state.benchmarks[suite].error = 'La requête d’évaluation a échoué. Réessayez depuis l’aperçu Vercel.';
  }
  state.benchmarks[suite].running = false;
  if (state.view === 'scenarios') render();
}

function downloadBenchmark(suite) {
  const report = state.benchmarks[suite].report;
  if (!report) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  link.download = `coordination-astra-${suite === 'large' ? '40-profils-' : ''}${report.ranAt.slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function render() {
  const views = { mois: monthView, planning: planningView, clients: clientsView, profiles: profilesView, data: dataView, scenarios: scenarioView };
  for (const item of document.querySelectorAll('[data-view]')) {
    if (item.dataset.view === state.view) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  main.innerHTML = views[state.view]();
  hydrate();
}

function openRequest(editing) {
  state.editing = editing;
  const existing = editing ? project()?.request : null;
  const request = existing || { id: 'DEM-001', client: '', place: '', commune: '', month: state.month, weekday: 2, start: 510, end: 660, duration: 120, contract: 600, consumed: 0, qualification: 'entretien' };
  const input = (label, name, type, value, options = '') => `<label>${label}<input name="${name}" type="${type}" value="${safe(value)}" ${options} required></label>`;
  requestDialog.innerHTML = `<form id="request-form"><div class="dialog-heading"><h2 id="request-title">${existing ? 'Modifier la demande' : 'Nouvelle demande'}</h2><button type="button" class="icon-button" data-action="close-dialog" aria-label="Fermer">${icon('close')}</button></div>
    <div class="dialog-content"><p class="subtext">Utilisez des codes pour le client et le lieu. Les heures sont en heure de Guadeloupe.</p>
    <div class="form-grid">
      ${input('Code de demande', 'id', 'text', request.id, 'maxlength="20" pattern="[A-Za-z0-9_\u005c-]+"')}
      ${input('Code client', 'client', 'text', request.client, 'maxlength="20" placeholder="C-024" pattern="[A-Za-z0-9_\u005c-]+"')}
      ${input('Commune', 'commune', 'text', request.commune, 'maxlength="50" placeholder="Baie-Mahault"')}
      ${input('Code de lieu', 'place', 'text', request.place, 'maxlength="20" placeholder="L-024" pattern="[A-Za-z0-9_\u005c-]+"')}
      ${input('Mois du projet', 'month', 'month', request.month, 'min="1000-01" max="9999-12"')}
      <label>Jour récurrent<select name="weekday">${weekdays.map((name, i) => `<option value="${i}"${i === request.weekday ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
      ${input('Début accepté', 'start', 'time', clock(request.start))}
      ${input('Fin acceptée', 'end', 'time', clock(request.end))}
      ${input('Durée d’une visite (min)', 'duration', 'number', request.duration, 'min="1" max="1440"')}
      <label>Qualification requise<select name="qualification">${Object.entries(QUALIFICATIONS).map(([code, label]) => `<option value="${code}"${code === request.qualification ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      ${input('Volume contractuel (min)', 'contract', 'number', request.contract, 'min="0" max="43200"')}
      ${input('Déjà servi ou réservé (min)', 'consumed', 'number', request.consumed, 'min="0" max="43200"')}
    </div><p class="form-error" id="form-error" role="alert" hidden></p></div>
    <div class="dialog-actions">${button('close-dialog', 'Annuler', '')}<button type="submit" class="button primary">Afficher les dates</button></div></form>`;
  hydrate(requestDialog);
  requestDialog.showModal();
}

function openReview() {
  const current = project();
  const result = plan(current.request, current.data, current.selections);
  const selected = result.rows.filter((row) => row.chosen);
  const remaining = result.rows.filter((row) => !row.chosen);
  reviewDialog.innerHTML = `<div class="dialog-heading"><h2 id="review-title">Projet de planning mensuel</h2><button class="icon-button" type="button" data-action="close-dialog" aria-label="Fermer">${icon('close')}</button></div>
    <div class="dialog-content"><p><strong>${hours(result.covered)} couvertes</strong> · ${hours(result.remaining)} à servir sur le contrat</p>
    ${selected.length ? `<ul class="review-list">${selected.map(({ date, chosen }) => `<li>${dateLabel(date, fullDate)} · ${spanTime(chosen.start, chosen.end)} · <strong>${profileName(current.data, chosen.id)}</strong></li>`).join('')}</ul>` : '<p class="subtext">Aucun créneau retenu.</p>'}
    ${remaining.length ? `<p class="subtext"><strong>Dates ouvertes</strong></p><ul class="review-list">${remaining.map((row) => `<li>${dateLabel(row.date, fullDate)} · ${row.options.length ? result.remaining < current.request.duration ? 'Solde à arbitrer' : 'Choix à effectuer' : 'À arbitrer'}</li>`).join('')}</ul>` : ''}
    ${result.overflow ? `<p class="subtext">${hours(result.overflow)} hors des dates de la demande.</p>` : ''}
    <p class="subtext">Cette validation s’applique à la maquette pour la session en cours.</p></div>
    <div class="dialog-actions">${button('close-dialog', 'Fermer', '')}${current.reviewed ? '' : button('confirm-review', 'Valider dans la maquette', 'check', 'primary', selected.length ? '' : 'disabled')}</div>`;
  hydrate(reviewDialog);
  reviewDialog.showModal();
}

function announce(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

document.addEventListener('click', (event) => {
  const control = event.target.closest('button');
  if (!control) return;
  const { view, action, scenario, date, profile, filter, client, caseId, suite } = control.dataset;
  if (view) navigate(view);
  if (action === 'single-request') navigate('planning');
  if (action === 'month-tab') {
    state.monthTab=control.dataset.tab;
    state.monthQuery='';
    render();
    document.querySelector('[data-tab="'+state.monthTab+'"]').focus({preventScroll:true});
  }
  if (action === 'scenario') loadScenario(scenario);
  if (action === 'run-benchmark') runAstraBenchmark(suite);
  if (action === 'download-benchmark') downloadBenchmark(suite);
  if (action === 'open-client') openClient(client);
  if (action === 'open-scale-case') openScaleCase(caseId);
  if (action === 'toggle-profile-mode') {
    state.baselineProfiles = !state.baselineProfiles;
    navigate('profiles');
    document.querySelector('[data-action="toggle-profile-mode"]').focus();
  }
  if (action === 'previous') stepMonth(-1);
  if (action === 'next') stepMonth(1);
  if (action === 'new-request' || action === 'edit-request') openRequest(action === 'edit-request');
  if (action === 'close-dialog') control.closest('dialog').close();
  if (action === 'review') openReview();
  if (action === 'filter') {
    state.filter = filter;
    state.openDate = '';
    render();
    document.querySelector(`[data-filter="${filter}"]`).focus({ preventScroll: true });
  }
  if (action === 'toggle-date') {
    state.openDate = state.openDate === date ? '' : date;
    render();
    document.querySelector(`[data-action="toggle-date"][data-date="${date}"]`).focus({ preventScroll: true });
  }
  if (action === 'pick') {
    const current = project();
    const proposed = { ...current.selections };
    const removing = proposed[date] === profile;
    if (removing) delete proposed[date];
    else proposed[date] = profile;

    const result = plan(current.request, current.data, proposed);
    const kept = result.rows.filter((row) => row.chosen).length;
    if (kept !== Object.keys(proposed).length) {
      announce('Choix refusé. Vérifiez le solde et la disponibilité.');
      return;
    }
    current.selections = proposed;
    current.reviewed = false;
    render();
    const next = document.querySelector(`[data-action="pick"][data-date="${date}"][data-profile="${CSS.escape(profile)}"]`) || document.querySelector(`[data-filter="${state.filter}"]`);
    if (next) next.focus({ preventScroll: true });
    announce(removing ? 'Créneau retiré du projet.' : 'Créneau retenu dans le projet.');
  }
  if (action === 'confirm-review') {
    project().reviewed = true;
    reviewDialog.close();
    render();
    document.querySelector('[data-action="review"]').focus({ preventScroll: true });
    announce('Projet revu dans la maquette.');
  }
});

function applyDirectoryFilter(control) {
  const { directory, field } = control.dataset;
  if (!directory || !field) return;
  const isClient = directory === 'clients';
  const filters = isClient ? state.clientFilters : state.profileFilters;
  filters[field] = control.value;
  if (isClient) state.clientPage = 1;
  const list = document.querySelector('#directory-results');
  list.innerHTML = isClient ? clientCards() : profileCards();
  hydrate(list);
}

main.addEventListener('input', (event) => {
  if (event.target.id === 'month-query') {
    state.monthQuery = event.target.value;
    document.querySelector('#month-results').innerHTML = monthResults(generalPlan());
  }
  if (event.target.dataset.field === 'query') applyDirectoryFilter(event.target);
});

main.addEventListener('change', (event) => {
  if (event.target.id === 'month-reason') {
    state.monthReason = event.target.value;
    document.querySelector('#month-results').innerHTML = monthResults(generalPlan());
    return;
  }
  if (event.target.matches('[data-client-page]')) {
    state.clientPage = Number(event.target.value);
    const list = document.querySelector('#directory-results');
    list.innerHTML = clientCards();
    hydrate(list);
    list.querySelector('[data-client-page]').focus();
    return;
  }
  if (event.target.dataset.directory && event.target.dataset.field !== 'query') {
    applyDirectoryFilter(event.target);
    return;
  }
  if (event.target.id === 'scenario-picker') {
    loadScenario(event.target.value);
    document.getElementById('scenario-picker').focus({ preventScroll: true });
    return;
  }
  if (!['period-month', 'period-year'].includes(event.target.id)) return;
  const { id } = event.target;
  const year = Number(document.querySelector('#period-year').value);
  const month = Number(document.querySelector('#period-month').value);
  setMonth(year, month);
  document.getElementById(id).focus({ preventScroll: true });
});

requestDialog.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.target));
  const request = { ...fields, weekday: Number(fields.weekday), start: toMinutes(fields.start), end: toMinutes(fields.end), duration: Number(fields.duration), contract: Number(fields.contract), consumed: Number(fields.consumed) };
  const error = document.querySelector('#form-error');
  if (request.end - request.start < request.duration || request.consumed > request.contract || !request.commune.trim()) {
    error.textContent = !request.commune.trim() ? 'Renseignez la commune.' : request.consumed > request.contract ? 'Le volume déjà servi ou réservé dépasse le volume contractuel.' : 'La plage acceptée doit couvrir toute la durée de la visite.';
    error.hidden = false;
    return;
  }
  const current = state.editing && request.month === state.month ? project() : null;
  if (!current && state.projects.has(request.month)) {
    error.textContent = 'Une demande figure déjà sur ce mois. Ouvrez le mois et modifiez cette demande.';
    error.hidden = false;
    return;
  }
  state.projects.set(request.month, { request, data: current?.data || emptyData, scenario: current?.scenario, selections: {}, reviewed: false });
  state.month = request.month;
  state.openDate = '';
  state.filter = 'all';
  requestDialog.close();
  navigate('planning');
  document.querySelector('[data-action="edit-request"]').focus({ preventScroll: true });
});

async function loadSupabaseSamples() {
  if (location.protocol !== 'https:') return;
  const initial = project();
  try {
    const response = await fetch('/api/demo-scenarios', { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return;
    const rows = await response.json();
    const samples = SCENARIOS.map(({ id }) => {
      const { payload } = rows.find(({ scenario_id }) => scenario_id === id) || {};
      if (!payload?.request || !Array.isArray(payload.profiles) || !Array.isArray(payload.availability) || !Array.isArray(payload.assignments) || !Array.isArray(payload.trips)) throw new Error('Incomplete scenario');
      return [id, { ...payload, trips: new Map(payload.trips) }];
    });
    state.samples = new Map(samples);
    if (state.projects.get(DEMO_MONTH) === initial && !Object.keys(initial.selections).length && !initial.reviewed) {
      const sample = state.samples.get('reference');
      Object.assign(initial, { request: sample.request, data: sample });
      if (state.view === 'planning' || (state.view === 'profiles' && state.baselineProfiles)) render();
    }
    if (state.view === 'data') render();
  } catch {
    // The bundled scenarios keep the demo usable when the remote source is unavailable.
  }
}

async function loadSupabasePortfolio() {
  if (location.protocol !== 'https:') return;
  try {
    const response = await fetch('/api/demo-scenarios?dataset=portfolio', { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return;
    const [{ payload, report } = {}] = await response.json();
    if (!Array.isArray(payload?.clients) || !Array.isArray(payload.profiles) || !Array.isArray(payload.cases)) return;
    if (!payload.clients.every((client) => client && Object.hasOwn(clientTypes, client.type))) return;
    state.catalog = payload;
    state.catalogRemote = true;
    if (report?.suite === 'large' && Array.isArray(report.results) && !state.benchmarks.large.running && !state.benchmarks.large.report) {
      state.benchmarks.large.report = report;
    }
    const list = document.querySelector('#directory-results');
    if (list) {
      list.innerHTML = state.view === 'clients' ? clientCards() : profileCards();
      hydrate(list);
    } else if (state.view === 'data' || state.view === 'scenarios' || state.view === 'mois') render();
  } catch {
    // The bundled catalog remains available if the preview source is unreachable.
  }
}

loadScenario('reference');
if (viewNames.includes(initialView) && initialView !== 'planning') navigate(initialView);
else if (!initialView) navigate('mois');
window.addEventListener('hashchange', () => {
  const view = location.hash.slice(1);
  if (viewNames.includes(view) && view !== state.view) navigate(view);
});
loadSupabaseSamples();
loadSupabasePortfolio();
