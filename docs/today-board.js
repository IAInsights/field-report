import {el,button,line} from './field-controls.js?v=20261130-report1';

const dayFormat=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const parisDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const formatDay=value=>dayFormat.format(new Date(value+'T12:00:00Z'));
const labels={todo:'À compléter',open:'En cours',closed:'Envoyé'};
export const isReportOverdue = (row, today) => (row.state === 'todo' || row.state === 'open') && row.day < today;
export const reportStateLabel = (state, overdue) => (overdue ? 'En retard · ' : '') + labels[state];
const time=value=>String(value||'').match(/(?:^|T|\s)(\d{2}:\d{2})/)?.[1]||'';

// Segments either side of a break describe one report, never separate reports.
export function dailySchedule(item) {
  const segments=item.day_plan?.segments||item.segments||[];
  return [...new Set(segments.map(segment=>[time(segment.start_datetime),time(segment.end_datetime)].filter(Boolean).join('–')).filter(Boolean))].sort().join(' · ');
}

export function dailyPlaces(item) {
  const locations=item.day_plan?.locations||item.locations||[];
  return [...new Set(locations.map(location=>location.terminal_label).filter(Boolean))].join(' · ')||item.terminal_label||'';
}

export async function renderTodayBoard(root,{report,api,promoter,onOpen,onCorrect,isCurrent=()=>root.isConnected}) {
  let snapshot,loading=false,generation=0;
  const heading=el('header','today-board-heading');
  const headingText=el('div'),day=el('p','muted');
  headingText.append(el('h2','','Mes rapports journaliers'),day);
  const refresh=button('Actualiser',()=>load());heading.append(headingText,refresh);
  const explanation=line('Un seul rapport par journée travaillée. Additionne l’activité de toute la journée, y compris lorsque le planning prévoit plusieurs horaires.');
  const error=el('p','notice error');error.hidden=true;error.setAttribute('role','alert');
  const totals=el('div','today-board-totals');
  const status=el('p','today-board-state');status.setAttribute('role','status');
  const todaySection=el('section','pending-group'),previousSection=el('section','pending-group');
  const sent=el('details','sent-reports');
  const sentTitle=el('summary'),sentRows=el('div','today-board-rows');sent.append(sentTitle,sentRows);
  root.replaceChildren(heading,explanation,error,totals,status,todaySection,previousSection,sent);

  function rowCard(row) {
    const overdue=isReportOverdue(row,snapshot.today);
    const card=el('article',overdue?'today-assignment report-overdue':'today-assignment');
    const info=el('div','today-assignment-info');
    info.append(el('h3','',formatDay(row.day)),line(dailyPlaces(row)||'Lieu du planning GI'));
    const hours=dailySchedule(row);
    if(hours)info.append(line(hours));
    else info.append(el('small','muted','Journée planifiée · horaires non renseignés dans GI'));
    const state=el('span','today-assignment-status '+row.state,reportStateLabel(row.state,overdue));
    const controls=el('div','today-assignment-actions');controls.append(state);
    const correcting=row.state==='closed';
    if(correcting?row.can_edit&&onCorrect:row.can_open) {
      const open=button(correcting?'Corriger':row.state==='open'?'Reprendre le rapport':'Remplir le rapport',async()=>{
        if(loading||!isCurrent())return;
        if(parisDay.format(new Date())!==snapshot.today){await load();return;}
        open.disabled=true;
        try {await (correcting?onCorrect:onOpen)({...row});}
        catch(err){if(isCurrent()){error.hidden=false;error.textContent=err.message||'Le rapport est indisponible. Actualise la liste.';}}
        finally{open.disabled=false;}
      },correcting?'secondary':'primary');controls.append(open);
    } else if(row.reason)controls.append(el('small','muted',row.reason));
    card.append(info,controls);return card;
  }
  function displayGroup(section,title,items,emptyMessage) {
    section.replaceChildren(el('h3','pending-group-title',title));
    if(items.length) {
      const list=el('div','today-board-rows');list.append(...items.map(rowCard));section.append(list);
    } else section.append(line(emptyMessage));
  }
  function ownDays(rows,allow) {
    const found=new Set();
    return rows.filter(row=>{
      if(String(row.promoter_id)!==String(promoter.id)||!allow(row)||found.has(row.day))return false;
      found.add(row.day);return true;
    }).sort((a,b)=>b.day.localeCompare(a.day));
  }
  function draw() {
    if(!snapshot||!isCurrent())return;
    day.textContent='Situation au '+formatDay(snapshot.today);
    const pending=row=>row.state==='todo'||row.state==='open';
    const current=ownDays(snapshot.assignments,row=>pending(row)&&row.day===snapshot.today);
    const previous=ownDays(snapshot.previous,row=>pending(row)&&row.day<snapshot.today);
    const completed=ownDays(snapshot.completed,row=>row.state==='closed'&&row.day<=snapshot.today);
    const total=current.length+previous.length;
    totals.replaceChildren();totals.hidden=!total&&!completed.length;
    for(const [label,n] of [['À compléter',total],['Envoyés',completed.length]]) {
      const metric=el('div');metric.append(el('strong','',String(n)),el('span','',label));totals.append(metric);
    }
    status.textContent=total?total+' journée'+(total===1?'':'s')+' à compléter.':'Tous les rapports prévus jusqu’à aujourd’hui sont complétés.';
    if(!total&&!completed.length)status.textContent='Aucun rapport prévu jusqu’à aujourd’hui pour cet ambassadeur.';
    todaySection.hidden=!total;previousSection.hidden=!previous.length;
    displayGroup(todaySection,'Aujourd’hui',current,'Aucun rapport à compléter pour aujourd’hui.');
    displayGroup(previousSection,'Jours précédents à compléter',previous,'');
    sent.hidden=!completed.length;
    sentTitle.textContent='Rapports envoyés ('+completed.length+')';
    sentRows.replaceChildren(...completed.map(rowCard));
  }
  async function load() {
    if(!isCurrent())return;
    const own=++generation;loading=true;refresh.disabled=true;error.hidden=true;
    status.textContent='Chargement des rapports journaliers…';
    try {
      const data=await api('daily_assignments',{slug:report.slug,promoter_id:promoter.id});
      if(!isCurrent()||own!==generation)return;
      if(!data?.today||!Array.isArray(data.assignments)||!Array.isArray(data.previous)||!Array.isArray(data.completed))throw Error('Le planning reçu est incomplet. Réessaie le chargement.');
      snapshot=data;draw();
    } catch(err) {
      if(!isCurrent()||own!==generation)return;
      error.textContent=err.message||'Les rapports journaliers sont indisponibles.';error.hidden=false;
      status.textContent='Actualise la liste pour réessayer.';
    } finally {if(own===generation){loading=false;refresh.disabled=false;}}
  }
  await load();
  const clock=setInterval(()=>{
    if(!isCurrent()){clearInterval(clock);return;}
    if(snapshot&&!loading&&parisDay.format(new Date())!==snapshot.today)void load();
  },30000);
  clock.unref?.();
}
