// Repère fictif en kilomètres. Ces points servent uniquement au jeu de démonstration.
const anchors = {
  'Baie-Mahault':[0,0], 'Les Abymes':[8,4], 'Pointe-à-Pitre':[6,0], 'Le Gosier':[12,-4],
  'Le Moule':[28,12], 'Sainte-Anne':[22,-4], 'Saint-François':[34,-3],
  'Anse-Bertrand':[15,33], 'Port-Louis':[11,27], 'Petit-Canal':[13,19], 'Morne-à-l’Eau':[15,11],
  'Basse-Terre':[-20,-36], 'Baillif':[-22,-32], 'Bouillante':[-23,-17], 'Capesterre-Belle-Eau':[-7,-24],
  'Deshaies':[-22,7], 'Gourbeyre':[-16,-34], 'Goyave':[-6,-15], 'Lamentin':[-7,3],
  'Petit-Bourg':[-4,-8], 'Pointe-Noire':[-23,-6], 'Saint-Claude':[-17,-31], 'Sainte-Rose':[-13,9],
  'Trois-Rivières':[-12,-34], 'Vieux-Fort':[-16,-39], 'Vieux-Habitants':[-23,-26],
  'Grand-Bourg':[30,-42,'marie'], 'Saint-Louis':[28,-33,'marie'], 'Capesterre-de-Marie-Galante':[40,-40,'marie'],
  'Terre-de-Haut':[-8,-50,'haut'], 'Terre-de-Bas':[-14,-50,'bas'], 'La Désirade':[50,5,'desirade'],
};
const weekdays = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
function hash(s) { let n=2166136261; for(const c of s) n=Math.imul(n^c.charCodeAt(0),16777619); return n>>>0; }
const minutes = t => Number(t.slice(0,2))*60+Number(t.slice(3));
const clock = n => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');

export function inputStamp({clients,profiles,cases}) {
  const ordered = v => !v || typeof v!=='object' ? v : Array.isArray(v) ? v.map(ordered) :
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])]));
  return hash(JSON.stringify(ordered([clients,profiles,cases]))).toString(16);
}

export function decemberInputs(catalog) {
  const points = new Map();
  function addPoint(code,town) {
    const anchor=anchors[town];
    if (!anchor) return;
    const offset = axis => (hash(axis+code)%401-200)/100;
    points.set(code,[anchor[0]+offset('x'),anchor[1]+offset('y'),anchor[2] || 'principale']);
  }
  for(const c of catalog.clients) addPoint(c.id,c.commune);
  for(const p of catalog.profiles) addPoint(p.base,p.commune);
  addPoint('LOC-PORT','Pointe-à-Pitre');
  addPoint('LOC-DOCK','Pointe-à-Pitre');
  const days = new Map();
  for(let n=1;n<=31;n++) {
    const date='2026-12-'+String(n).padStart(2,'0');
    const weekday=new Date(date+'T12:00:00Z').getUTCDay();
    const fixtures=catalog.cases.filter(f=>f.date===date);
    const fixed=fixtures.flatMap(f=>f.fixed);
    const exceptions=Object.assign({},...fixtures.map(f=>f.timeOverrides));
    const windows=new Map();
    for(const [i,p] of catalog.profiles.entries()) {
      const regular=p.days.includes(weekdays[weekday]);
      const additional=weekday!==0 && (weekday+i)%4!==0;
      const override=exceptions[p.id] || {};
      const free=(regular || additional) && override.status!=='absent';
      const early=(i+weekday)%3!==0;
      const start=regular ? p.start : early?'07:00':'12:00';
      const end=regular ? p.end : early?'13:00':'18:00';
      windows.set(p.id,{start,end,departureTime:override.departureTime || start,status:free?'confirmed':'absent'});
    }
    const overrides=new Map(fixtures.flatMap(f=>f.trips).map(([a,b,t])=>[a+'|'+b,t]));
    const travel=(a,b)=>{
      if(a===b) return 0;
      const prior=overrides.get(a+'|'+b);
      if(prior!==undefined) return prior;
      const x=points.get(a),y=points.get(b);
      if(!x || !y) return undefined;
      const crossing=x[2]!==y[2];
      const distance=Math.hypot(x[0]-y[0],x[1]-y[1]);
      const transfers=crossing ? (x[2]==='principale'||y[2]==='principale'?55:75) : 0;
      return Math.ceil(5+distance*(crossing?1.1:1.65)+transfers+hash(a+'>'+b+'@'+date)%7);
    };
    days.set(date,{windows,fixed:[...fixed],travel,weekday,exceptions});
  }
  // Ventiler le cumul déjà engagé, au point de départ, hors des fenêtres proposées.
  // Ces blocs remplacent le cumul dans la tournée, sans augmenter le compteur mensuel.
  for(const p of catalog.profiles) {
    let left=p.monthlyContracts?.['2026-12']?.otherBooked || 0;
    for(const day of days.values()) {
      if(!left) break;
      if(!day.weekday || day.exceptions[p.id]?.status==='absent') continue;
      const w=day.windows.get(p.id);
      const occupied=day.fixed.filter(v=>v.staff===p.id).map(v=>[minutes(v.start),minutes(v.end)]);
      if(w.status==='confirmed') occupied.push([minutes(w.start),minutes(w.end)]);
      let cursor=360, daily=360;
      for(const [from,to] of [...occupied,[1140,1140]].sort((a,b)=>a[0]-b[0])) {
        const length=Math.min(Math.max(0,from-cursor),left,daily);
        if(length>0) {
          day.fixed.push({staff:p.id,place:p.base,start:clock(cursor),end:clock(cursor+length),fromMonthlyTotal:true});
          left-=length; daily-=length;
        }
        cursor=Math.max(cursor,to);
      }
    }
    if(left) throw new Error('Heures engagées non ventilées pour '+p.id);
  }
  // Hypothèse soumise à accord. Les blocs de travail déjà datés restent fixes.
  for (const p of catalog.profiles.filter(p=>p.windowExtension || p.morningSwap)) {
    for (const day of days.values()) {
      const w=day.windows.get(p.id);
      if(w.status!=='confirmed') continue;
      if(p.morningSwap && [2,5].includes(day.weekday) && w.start==='12:30' && w.end==='17:30') {
        w.start='07:00'; w.end='12:00';
        if(!day.exceptions[p.id]?.departureTime) w.departureTime=w.start;
      }
      if(!p.windowExtension) continue;
      w.start=clock(Math.min(minutes(w.start),Math.max(390,minutes(w.start)-p.windowExtension)));
      w.end=clock(Math.max(minutes(w.end),Math.min(1140,minutes(w.end)+p.windowExtension)));
      if(!day.exceptions[p.id]?.departureTime) w.departureTime=w.start;
    }
  }
  return days;
}
