import {el,button,actions,line} from './field-controls.js?v=20261130-report1';

const dayFormat=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const parisDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const formatDay=value=>dayFormat.format(new Date(value+'T12:00:00Z'));
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const labels={todo:'À compléter',open:'En cours',closed:'Complété'};

export async function renderTodayBoard(root,{report,api,onOpen,isCurrent=()=>root.isConnected}) {
  let snapshot,filter='all',search='',loading=false,generation=0;
  const heading=el('header','today-board-heading');
  const headingText=el('div'),day=el('p','muted');
  headingText.append(el('h2','','Créneaux du jour'),day);
  const refresh=button('Actualiser',()=>load());
  heading.append(headingText,refresh);
  const error=el('p','notice error');error.hidden=true;error.setAttribute('role','alert');
  const totals=el('div','today-board-totals');
  const controls=el('div','today-board-controls');
  const searchField=el('label','field');searchField.append(el('span','field-label','Rechercher dans le planning'));
  const searchInput=el('input');searchInput.type='search';searchInput.placeholder='Ambassadeur ou lieu';searchField.append(searchInput);
  const filters=el('div','today-board-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','État du rapport');
  const filterButtons=new Map();
  for(const [key,label] of [['all','Tous'],['remaining','À compléter'],['closed','Complétés']]) {
    const b=button(label,()=>{filter=key;draw();});b.setAttribute('aria-pressed',String(key===filter));filters.append(b);filterButtons.set(key,b);
  }
  controls.append(searchField,filters);
  const status=el('p','today-board-state');status.setAttribute('role','status');
  const rows=el('div','today-board-rows');
  const previous=el('section','today-previous');previous.hidden=true;
  root.replaceChildren(heading,error,totals,controls,status,rows,previous);
  searchInput.addEventListener('input',()=>{search=normalize(searchInput.value.trim());draw();});

  function rowCard(row,older=false) {
    const card=el('article','today-assignment');
    const info=el('div','today-assignment-info');
    info.append(el('h3','',row.promoter_name||'Ambassadeur affecté'));
    const hours=[row.start_datetime,row.end_datetime].filter(Boolean).map(v=>String(v).slice(0,5)).join('–');
    const meta=[older?formatDay(row.day):null,row.terminal_label,hours].filter(Boolean);
    info.append(line(meta.join(' · ')));
    if(!hours)info.append(el('small','muted','Affectation journalière · horaires à préciser dans GI'));
    const state=el('span','today-assignment-status '+row.state,labels[row.state]||'À vérifier');
    const actionsArea=el('div','today-assignment-actions');actionsArea.append(state);
    if(row.can_open&&row.state!=='closed') {
      const open=button(row.state==='open'?'Reprendre le rapport':'Remplir le rapport',async()=>{
        if(loading||!isCurrent())return;
        if(!older&&parisDay.format(new Date())!==snapshot.today){await load();return;}
        open.disabled=true;
        try {await onOpen({...row});}
        catch(err){if(isCurrent()){error.hidden=false;error.textContent=err.message||'Le rapport est indisponible. Actualise le planning.';}}
        finally{open.disabled=false;}
      },'primary');
      actionsArea.append(open);
    } else if(row.state==='closed') {
      actionsArea.append(el('small','muted','Rapport envoyé'));
    } else if(row.reason) {
      actionsArea.append(el('small','muted',row.reason));
    }
    card.append(info,actionsArea);return card;
  }
  function draw() {
    if(!snapshot||!isCurrent())return;
    day.textContent=formatDay(snapshot.today);
    const items=snapshot.assignments||[];
    const completed=items.filter(row=>row.state==='closed').length;
    totals.replaceChildren();
    for(const [label,n] of [['À compléter',items.length-completed],['Complétés',completed]]) {
      const metric=el('div');metric.append(el('strong','',String(n)),el('span','',label));totals.append(metric);
    }
    for(const [key,b] of filterButtons)b.setAttribute('aria-pressed',String(key===filter));
    const matches=items.filter(row=>(filter==='all'||(filter==='closed'?row.state==='closed':row.state!=='closed'))&&
      (!search||normalize([row.promoter_name,row.terminal_label].join(' ')).includes(search)));
    status.textContent=items.length?matches.length+' créneau'+(matches.length===1?'':'x')+' affiché'+(matches.length===1?'':'s'):
      'Aucun créneau attribué aujourd’hui dans le planning de cette campagne.';
    rows.replaceChildren(...matches.map(row=>rowCard(row)));
    if(items.length&&!matches.length)rows.append(line('Aucun créneau ne correspond à ces filtres.'));
    previous.replaceChildren();previous.hidden=!snapshot.previous?.length;
    if(snapshot.previous?.length) {
      const content=el('details'),summary=el('summary','','Brouillons des jours précédents ('+snapshot.previous.length+')');
      const drafts=el('div','today-board-rows');
      drafts.append(...snapshot.previous.map(row=>rowCard(row,true)));
      content.append(summary,line('Termine les rapports déjà commencés à leur date d’origine.'),drafts);previous.append(content);
    }
  }
  async function load() {
    if(!isCurrent())return;
    const own=++generation;loading=true;refresh.disabled=true;error.hidden=true;
    status.textContent='Chargement du planning du jour…';
    try {
      const data=await api('today_assignments',{slug:report.slug});
      if(!isCurrent()||own!==generation)return;
      if(!data?.today||!Array.isArray(data.assignments))throw Error('Le planning reçu est incomplet. Réessaie le chargement.');
      snapshot=data;draw();
    } catch(err) {
      if(!isCurrent()||own!==generation)return;
      error.textContent=err.message||'Le planning du jour est indisponible.';error.hidden=false;
      status.textContent='Actualise le planning pour réessayer.';
    } finally {if(own===generation){loading=false;refresh.disabled=false;}}
  }
  await load();
  // An open shared terminal can cross midnight without reloading the application.
  const clock=setInterval(()=>{
    if(!isCurrent()){clearInterval(clock);return;}
    if(snapshot&&!loading&&parisDay.format(new Date())!==snapshot.today)void load();
  },30000);
  clock.unref?.();
}
