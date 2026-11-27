import { inputStamp } from './december-inputs.mjs';

export const adjustments = {
  time: ['Avancer certains passages', 'Proposer aux particuliers de commencer le ménage ou le linge jusqu’à 90 minutes plus tôt, à partir de 6 h 30. La date et l’heure limite de fin restent celles du contrat.'],
  shift: ['Assouplir certaines disponibilités', 'Demander une plage élargie d’au plus une heure à chaque extrémité des journées déjà disponibles, entre 6 h 30 et 19 h. Les engagements déjà datés et les jours d’absence sont conservés.'],
  area: ['Élargir les secteurs de tournée', 'Demander aux intervenants concernés s’ils acceptent un secteur voisin relié par la route. Les durées de trajet et les disponibilités sont vérifiées pour chaque passage.'],
  both: ['Combiner les trois ajustements', 'Recueillir les accords des clients et des intervenants indiqués pour chaque visite supplémentaire. Les gains des mesures se recoupent.'],
  activation: ['Proposer des matinées et des accès de site', 'Aux Saintes, proposer à INT-122 et INT-130 de déplacer les permanences du mardi et du vendredi de 12 h 30–17 h 30 à 7 h–12 h. Vérifier auprès des sites si INT-111, INT-128 et INT-135 peuvent obtenir leur badge. Chaque accès doit être délivré avant la visite.'],
  team: ['Combiner les mesures avec les 40 intervenants', 'Simuler ensemble les plages clients, les disponibilités, les secteurs voisins, les permanences du matin aux Saintes et la délivrance des badges de site.'],
  reserve: ['Mobiliser un renfort en Basse-Terre', 'Simuler un renfort de 35 h sur le mois, basé à Petit-Bourg, disponible du lundi au samedi de 7 h à 16 h 30, avec 36 mois d’expérience vérifiée en entretien du domicile et préparation de repas.'],
  package: ['Combiner les mesures et le renfort', 'Ajouter aux mesures proposées pour les 40 intervenants un renfort de 35 h basé à Petit-Bourg, qualifié en entretien et repas, disponible du lundi au samedi de 7 h à 16 h 30.'],
};
const adjacent = { centre:['basse','est','nord'], basse:['centre'], est:['centre','nord'], nord:['centre','est'] };
export function scenarioCatalog(catalog,kind) {
  if (!Object.hasOwn(adjustments,kind)) throw new Error('Scénario inconnu');
  const combined=['both','team','package'].includes(kind);
  const activate=['activation','team','package'].includes(kind);
  const profiles = catalog.profiles.map(p=>({
    ...p,...(kind==='shift'||combined ? {windowExtension:60}:{}),
    ...(activate && ['INT-122','INT-130'].includes(p.id) ? {morningSwap:true}:{}),
    ...(activate && ['INT-111','INT-128','INT-135'].includes(p.id) ? {badges:[...new Set([...p.badges,'SITE_COLLECTIF'])]}:{}),
    zones:kind==='area'||combined ? [...new Set(p.zones.flatMap(z=>[z,...(adjacent[z] || [])]))] : p.zones,
  }));
  if (kind==='reserve'||kind==='package') profiles.push({
    id:'REN-01',name:'Renfort fictif',commune:'Petit-Bourg',base:'DEP-REN-01',zones:['basse'],badges:[],
    skills:['entretien','repas'].map(code=>({code,months:36,verified:true,validTo:null})),
    start:'07:00',end:'16:30',days:['Lun','Mar','Mer','Jeu','Ven','Sam'],
    monthlyContracts:{'2026-12':{target:2100,max:2100,otherBooked:0}},
  });
  const clients = kind!=='time' && !combined ? catalog.clients : catalog.clients.map(c=>{
    if(c.type!=='Particulier' || !['entretien','linge'].includes(c.skill)) return c;
    return {...c,requests:c.requests.map(r=>{
      const [h,m]=r.start.split(':').map(Number);
      const start=Math.min(h*60+m,Math.max(390,h*60+m-90));
      return {...r,start:String(Math.floor(start/60)).padStart(2,'0')+':'+String(start%60).padStart(2,'0')};
    })};
  });
  return {...catalog,clients,profiles};
}

export function referenceKey(catalog,assignments) {
  // Inclure les choix retenus pour invalider les comparaisons après modification du brouillon.
  return inputStamp({clients:catalog.clients,profiles:catalog.profiles,cases:[catalog.cases,assignments]});
}
