import {el,button,line} from './field-controls.js?v=20261130-report1';

const dayFormat=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const parisDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const formatDay=value=>dayFormat.format(new Date(value+'T12:00:00Z'));
const labels={todo:'À compléter',open:'En cours'};

export async function renderTodayBoard(root,{report,api,promoter,onOpen,isCurrent=()=>root.isConnected}) {
  let snapshot,loading=false,generation=0;
  const heading=el('header','today-board-heading');
  const headingText=el('div'),day=el('p','muted');
  headingText.append(el('h2','','Mes rapports à compléter'),day);
  const refresh=button('Actualiser',()=>load());heading.append(headingText,refresh);
  const error=el('p','notice error');error.hidden=true;error.setAttribute('role','alert');
  const totals=el('div','today-board-totals');
  const status=el('p','today-board-state');status.setAttribute('role','status');
  const todaySection=el('section','pending-group'),previousSection=el('section','pending-group');
  root.replaceChildren(heading,error,totals,status,todaySection,previousSection);

  function rowCard(row) {
    const card=el('article','today-assignment');
    const info=el('div','today-assignment-info');
    info.append(el('h3','',row.terminal_label||'Lieu du planning GI'),line(formatDay(row.day)));
    const hours=[row.start_datetime,row.end_datetime].filter(Boolean).map(v=>String(v).slice(0,5)).join('–');
    if(hours)info.append(line(hours));
    else info.append(el('small','muted','Affectation journalière · horaires à préciser dans GI'));
    const state=el('span','today-assignment-status '+row.state,labels[row.state]);
    const controls=el('div','today-assignment-actions');controls.append(state);
    if(row.can_open) {
      const open=button(row.state==='open'?'Reprendre le rapport':'Remplir le rapport',async()=>{
        if(loading||!isCurrent())return;
        if(parisDay.format(new Date())!==snapshot.today){await load();return;}
        open.disabled=true;
        try {await onOpen({...row});}
        catch(err){if(isCurrent()){error.hidden=false;error.textContent=err.message||'Le rapport est indisponible. Actualise la liste.';}}
        finally{open.disabled=false;}
      },'primary');controls.append(open);
    } else if(row.reason)controls.append(el('small','muted',row.reason));
    card.append(info,controls);return card;
  }
  function displayGroup(section,title,items,emptyMessage) {
    section.replaceChildren(el('h3','pending-group-title',title));
    if(items.length) {
      const list=el('div','today-board-rows');list.append(...items.map(rowCard));section.append(list);
    } else section.append(line(emptyMessage));
  }
  function draw() {
    if(!snapshot||!isCurrent())return;
    day.textContent='Situation au '+formatDay(snapshot.today);
    const ownPending=row=>String(row.promoter_id)===String(promoter.id)&&Object.hasOwn(labels,row.state);
    const current=snapshot.assignments.filter(row=>ownPending(row)&&row.day===snapshot.today);
    const previous=(snapshot.previous||[]).filter(row=>ownPending(row)&&row.day<snapshot.today)
      .sort((a,b)=>b.day.localeCompare(a.day)||String(a.start_datetime||'').localeCompare(String(b.start_datetime||'')));
    const total=current.length+previous.length;
    totals.replaceChildren();totals.hidden=!total;
    for(const [label,n] of [['Aujourd’hui',current.length],['Jours précédents',previous.length]]) {
      const metric=el('div');metric.append(el('strong','',String(n)),el('span','',label));totals.append(metric);
    }
    status.textContent=total?total+' rapport'+(total===1?'':'s')+' à compléter.':'Aucun rapport à compléter jusqu’à aujourd’hui pour cet ambassadeur.';
    todaySection.hidden=!total;previousSection.hidden=!previous.length;
    displayGroup(todaySection,'Aujourd’hui',current,'Aucun rapport à compléter pour aujourd’hui.');
    displayGroup(previousSection,'Rapports précédents à compléter',previous,'');
  }
  async function load() {
    if(!isCurrent())return;
    const own=++generation;loading=true;refresh.disabled=true;error.hidden=true;
    status.textContent='Chargement des rapports à compléter…';
    try {
      const data=await api('pending_assignments',{slug:report.slug,promoter_id:promoter.id});
      if(!isCurrent()||own!==generation)return;
      if(!data?.today||!Array.isArray(data.assignments)||!Array.isArray(data.previous))throw Error('Le planning reçu est incomplet. Réessaie le chargement.');
      snapshot=data;draw();
    } catch(err) {
      if(!isCurrent()||own!==generation)return;
      error.textContent=err.message||'Les rapports à compléter sont indisponibles.';error.hidden=false;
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
