import {usesPlanningLocations, planningLocationKey} from './planning.js?v=20261130-terminals1';

import {el, button, actions, select, labelled, section, line, availableDestinations, categories, shopCategories, feedbackFields} from './field-controls.js?v=20261201-observations1';
import {shiftForm, shiftDraft} from './shift-report.js?v=20261201-observations1';
import {renderTodayBoard, isReportOverdue, reportStateLabel} from './today-board.js?v=20261222-overdue';
import {downloadMissingReports} from './missing-reports-png.js';
import {promoterPicker} from './promoter-picker.js?v=20261202-mobile-ui1';

const outcomeLabels = {approach:'Approche seule', qualified:'Échange qualifié', accompanied:'Accompagnement en boutique'};

const frenchDay = new Intl.DateTimeFormat('fr-FR', {
  weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'UTC'
});
const formatDay = day => frenchDay.format(new Date(day + 'T00:00:00Z'));

function showShiftPlanning(card, planning) {
  const current = planning.days.find(item => item.day === planning.today);
  const next = planning.days.find(item => item.day > planning.today && item.state === 'planned');
  if (current?.state === 'awaiting_hours') {
    card.append(el('h3', '', 'Affectation prévue aujourd’hui'));
    if (current.locations.length) card.append(line(current.locations.join(' · ')));
    card.append(line('Tes horaires détaillés ne sont pas encore disponibles dans GI.'));
  } else {
    card.append(line('Aucun créneau à démarrer entre hier et demain.'));
  }
  if (next) {
    card.append(el('h3', '', 'Prochaine affectation'), line([formatDay(next.day), ...next.locations].join(' · ')));
  } else if (!current) {
    card.append(line('Le planning GI ne contient aucune affectation à venir à ton nom pour cette campagne.'));
  }
}
function questionnaire(config, terminal, draft, saveDraft, onSubmit, onCancel, closing) {
  const card = section(closing ? 'Bilan de fin de shift' : 'Questionnaire');
  const form = el('form', 'form-grid');
  const feedback = el('p', 'status');
  feedback.setAttribute('role', 'alert');
  const questions = feedbackFields(config,terminal,draft,() => { saveDraft(); feedback.textContent = ''; });
  form.append(questions.node);
  const ok = el('button', 'btn btn-primary', closing ? 'Envoyer et terminer le shift' : 'Envoyer le rapport');
  ok.type = 'submit';
  const controls = onCancel ? [button('Retour au suivi', onCancel), ok] : [ok];
  form.append(feedback, actions(...controls));
  form.noValidate = true;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const {values,error,control} = questions.read();
    if (error) { feedback.textContent = error; control?.focus(); return; }
    onSubmit(values);
  });
  card.append(form);
  return card;
}

function destinationPicker(config, terminal, onlyStores, onItems) {
  const scoped = availableDestinations(config, terminal);
  const options = onlyStores ? scoped.filter(row => row.isStore === true) : scoped;
  const title = onlyStores ? 'Boutique d’arrivée' : 'Destinations conseillées (facultatif)';
  const wrap = el('fieldset', 'field');
  wrap.append(el('legend', '', title));
  const items = [];
  const chosen = el('div', 'selection-list');
  const error = el('p', 'status');
  error.setAttribute('role', 'status');
  const editor = el('div', 'form-grid');
  let picker, rawLabel, rawCategory;
  if (options.length) {
    picker = select(options, 'Choisir une destination');
    picker.setAttribute('aria-label', title);
    editor.append(picker);
  } else {
    rawLabel = el('input');
    rawLabel.maxLength = 100;
    rawLabel.placeholder = onlyStores ? 'Nom de la boutique' : 'Nom de la destination';
    rawCategory = select(categories.filter(option => !onlyStores || shopCategories.has(option.value)), 'Choisir une catégorie');
    editor.append(labelled(onlyStores ? 'Nom de la boutique' : 'Nom de la destination', rawLabel), labelled('Catégorie', rawCategory));
  }
  const labelFor = value => typeof value === 'string' ? options.find(item => item.value === value)?.label || value : value.label;
  function syncList() {
    chosen.replaceChildren();
    items.forEach((item, index) => {
      const remove = button('Retirer', () => { items.splice(index, 1); syncList(); });
      remove.setAttribute('aria-label', 'Retirer ' + labelFor(item));
      chosen.append(actions(el('span', '', labelFor(item)), remove));
    });
    onItems(onlyStores ? items[0] : [...items]);
    error.textContent = '';
  }
  function manualItem() {
    const label = rawLabel?.value.trim();
    if (label && rawCategory?.value) return {label, category: rawCategory.value};
  }
  function read() { return picker ? picker.value || undefined : manualItem(); }
  if (onlyStores) {
    const changed = () => { onItems(read()); error.textContent = ''; };
    picker?.addEventListener('change', changed);
    rawLabel?.addEventListener('input', changed);
    rawCategory?.addEventListener('change', changed);
  } else if (picker || rawLabel) {
    editor.append(button('Ajouter la destination', () => {
      const dest = read();
      if (!dest) { error.textContent = 'Choisis une destination ou complète son nom et sa catégorie.'; return; }
      if (items.some(item => JSON.stringify(item) === JSON.stringify(dest))) { error.textContent = 'Cette destination figure déjà dans la liste.'; return; }
      if (items.length >= 40) { error.textContent = '40 destinations maximum par contact.'; return; }
      items.push(dest);
      if (picker) picker.value = '';
      if (rawLabel) { rawLabel.value = ''; rawCategory.value = ''; }
      syncList();
    }));
  }
  wrap.append(chosen, editor, error);
  return {node: wrap, unfinished: () => !onlyStores && !!(picker?.value || rawLabel?.value.trim() || rawCategory?.value)};
}

function shiftText(shift, today) {
  if (today && shift.day && shift.source) {
    const when = shift.day < today ? 'Hier' : shift.day > today ? 'Demain' : 'Aujourd’hui';
    const hours = [shift.start_datetime, shift.end_datetime].filter(Boolean).map(t => t.slice(0,5)).join('–');
    return [when + ' · ' + formatDay(shift.day), hours, shift.terminal_label || shift.pos || shift.store_code, shift.role]
      .filter(Boolean).join(' · ');
  }
  if (shift.label) return shift.label;
  const raw = shift.start_datetime;
  const stamp = raw ? String(raw).replace('T',' ').slice(0, 16) : '';
  return [stamp, shift.pos || shift.store_code, shift.role].filter(Boolean).join(' · ') || 'Créneau ' + shift.id;
}

function journal(session) {
  const data = {approached: 0, qualified: 0, accompanied: 0, leaflets: 0};
  for (const entry of session.entries || []) {
    const payload = entry.payload || {};
    if (entry.metric_slug === 'leaflets') data.leaflets += Number(payload.quantity) || 0;
    if (entry.metric_slug !== 'contact' || !Object.hasOwn(outcomeLabels, payload.outcome)) continue;
    data.approached++;
    if (payload.outcome !== 'approach') data.qualified++;
    if (payload.outcome === 'accompanied') data.accompanied++;
  }
  return data;
}

function requestLabel(action) {
  return ({start: 'Démarrage du shift', open_assignment:'Ouverture du rapport', entry: 'Activité terrain', finish: 'Envoi du rapport', correct_report:'Enregistrement de la correction', submit: 'Réponse au rapport'})[action] || 'Saisie';
}

const inMemory = new Map();
function localJournal(key) {
  function get(suffix) {
    if (!key) return null;
    const slot = key + ':' + suffix;
    try { return JSON.parse(sessionStorage.getItem(slot)) ?? inMemory.get(slot) ?? null; }
    catch { return inMemory.get(slot) ?? null; }
  }
  function put(suffix, data) {
    if (!key) return;
    const slot = key + ':' + suffix;
    if (data == null) inMemory.delete(slot); else inMemory.set(slot, data);
    try {
      if (data == null) sessionStorage.removeItem(slot);
      else sessionStorage.setItem(slot, JSON.stringify(data));
    } catch { /* A restricted browser can still retry during this visit. */ }
  }
  function findPending(matches) {
    if(!key)return null;
    const slots=new Set(inMemory.keys());
    try {for(let i=0;i<sessionStorage.length;i++)slots.add(sessionStorage.key(i));}catch{}
    for(const slot of slots) {
      if(!slot?.startsWith(key+':pending:'))continue;
      const suffix=slot.slice(key.length+1),request=get(suffix);
      if(request&&matches(request))return {suffix,request};
    }
    return null;
  }
  return {get, put, findPending};
}

function reportHeader(report, preview, onExit) {
  const header = el('header', 'terrain-header');
  const heading = el('div');
  const title = report.title || report.name || report.slug;
  heading.append(el('small', 'eyebrow', preview ? 'Aperçu du rapport' : 'Espace ambassadeur'), el('h1', '', title));
  header.append(heading);
  if (onExit) header.append(button(preview ? 'Quitter l’aperçu' : 'Retour', onExit));
  return header;
}

/** Render a published report or a fully local admin preview. */
export async function renderTerrain(root, context) {
  const {report, preview, api, onExit} = context;
  if (report.slug === 'extime-hospitality' && report.config?.mode === 'shift') {
    return renderAssignedReports(root,context);
  }
  if (!(preview ? Array.isArray(report.preview_promoters) : report.select_promoter === true)) {
    return renderReport(root, context);
  }
  const host = el('div', 'terrain');
  const card = section('Choisir mon nom');
  const content = el('div', 'terrain-content');
  content.append(card);
  host.append(reportHeader(report, preview, onExit), content);
  root.replaceChildren(host);
  const status = line('Chargement des ambassadeurs du planning GI…');
  status.setAttribute('role', 'status');
  card.append(status);
  const chooseAgain = () => renderTerrain(root, context);
  try {
    let roster = preview ? report.preview_promoters : await api('campaign_promoters', {slug:report.slug});
    if (!root.contains(host)) return;
    if (preview) {
      status.textContent = report.preview_promoter_error
        ? 'La liste du planning est indisponible. Cet aperçu utilise un ambassadeur et des créneaux fictifs.'
        : 'Dans cet aperçu, les créneaux sont fictifs.';
      if (!roster.length) roster = [{id:0, name:'Ambassadeur de démonstration'}];
    } else if (!roster.length) {
      status.textContent = 'Aucun ambassadeur affecté au planning de cette campagne.';
      card.append(actions(button('Actualiser la liste', chooseAgain)));
      return;
    } else {
      status.textContent = 'Sélectionne ton nom pour retrouver tes créneaux et saisir ton activité.';
    }
    const names = new Map();
    for (const person of roster) names.set(person.name, (names.get(person.name) || 0) + 1);
    const picker = select(roster.map(person => ({value:person.id, label:names.get(person.name) > 1
      ? person.name + ' · GI ' + person.id : person.name})), 'Sélectionner mon nom');
    const next = button('Voir mes créneaux', () => {
      if (!root.contains(host)) return;
      const person = roster.find(p => String(p.id) === picker.value);
      if (!person) return;
      // Every action, including retries, is bound to this selection for the life of this form.
      const personApi = (action, input) => api(action, {...input, promoter_id:person.id});
      return renderReport(root, {...context, api:personApi}, person, chooseAgain);
    }, 'primary');
    next.disabled = true;
    picker.addEventListener('change', () => { next.disabled = !picker.value; });
    card.append(labelled('Ambassadeur', picker), actions(next));
  } catch (err) {
    if (!root.contains(host)) return;
    status.textContent = err.message || 'La liste des ambassadeurs est indisponible.';
    card.append(actions(button('Réessayer le chargement', chooseAgain)));
  }
}

async function renderAssignedReports(root,context) {
  const {report,preview,api,onExit,selectedPromoter}=context;
  let previewRows=context.previewRows;
  const host=el('div','terrain');
  host.append(reportHeader(report,preview,onExit));
  if(preview)host.append(el('p','notice','Aperçu avec des journées et des rapports fictifs. Les saisies et corrections restent dans cet aperçu.'));
  root.replaceChildren(host);
  const live=()=>root.contains(host);
  const chooseAgain=()=>renderTerrain(root,{...context,previewRows,selectedPromoter:null});
  if(!selectedPromoter) {
    const card=el('section','panel promoter-entry');host.append(card);
    const status=line('Chargement des ambassadeurs du planning GI…');status.setAttribute('role','status');card.append(status);
    try {
      const roster=preview?[{id:0,name:'Ambassadeur de démonstration'}]:await api('campaign_promoters',{slug:report.slug});
      if(!live())return;
      if(!Array.isArray(roster))throw Error('La liste des ambassadeurs est indisponible.');
      if(!roster.length){status.textContent='Aucun ambassadeur affecté à cette campagne.';card.append(button('Actualiser la liste',chooseAgain));return;}
      status.textContent='Sélectionne ton nom pour accéder à tes rapports.';status.classList.add('promoter-entry-help');
      const picker=promoterPicker(roster);
      const next=button('Faire / Consulter mes rapports',()=>{
        const person=roster.find(item=>String(item.id)===picker.value);if(!person||!live())return;
        return renderTerrain(root,{...context,previewRows,selectedPromoter:{id:person.id,name:person.name}});
      },'primary');
      next.disabled=true;picker.addEventListener('change',()=>{next.disabled=!picker.value;});
      const field=el('div','field');field.append(picker);
      const legend=el('div','promoter-legend');legend.setAttribute('aria-label','Légende des statuts du jour');
      legend.append(el('span','legend-today','Jaune : prévu aujourd’hui, rapport à envoyer'),el('span','legend-submitted','Vert : rapport envoyé pour aujourd’hui'));
      card.replaceChildren(field,status,legend,actions(next));
      const missing=el('section','missing-reports');
      const heading=el('div','missing-reports-heading');
      const count=el('span','missing-reports-count');
      heading.append(el('h3','','Rapports non réalisés'),count);
      const message=line('Chargement des rapports non réalisés…');message.setAttribute('role','status');
      const list=el('div','missing-reports-list');
      missing.append(heading,message,list);card.append(missing);
      const pending=[];let failures=0,cursor=0;
      const collect=(person,data)=>{
        if(!data?.today||!Array.isArray(data.assignments)||!Array.isArray(data.previous))throw Error('Planning incomplet');
        const seen=new Set();
        for(const row of [...data.assignments,...data.previous]){
          if(String(row.promoter_id)!==String(person.id)||!['todo','open'].includes(row.state)||!row.day||row.day>data.today||seen.has(row.day))continue;
          seen.add(row.day);pending.push({name:person.name,day:row.day,state:row.state,overdue:isReportOverdue(row,data.today)});
        }
      };
      if(preview){
        if(previewRows){
          for(const person of roster)collect(person,{today:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),assignments:previewRows,previous:[]});
        }else{
          const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
          pending.push({name:roster[0].name,day:today,state:'todo',overdue:false});
        }
      }else{
        const worker=async()=>{
          while(live()&&cursor<roster.length){
            const person=roster[cursor++];
            try{collect(person,await api('daily_assignments',{slug:report.slug,promoter_id:person.id}));}
            catch{failures++;}
          }
        };
        await Promise.all(Array.from({length:Math.min(4,roster.length)},worker));
      }
      if(!live())return;
      pending.sort((a,b)=>b.day.localeCompare(a.day)||a.name.localeCompare(b.name,'fr'));
      count.textContent=String(pending.length)+(failures?'+':'');
      message.textContent=failures?'Liste partielle : certains rapports sont indisponibles.':pending.length?'':'Tous les rapports prévus sont envoyés.';
      message.hidden=!message.textContent;
      const entries=pending.map(row=>({
        name:row.name, date:formatDay(row.day), overdue:row.overdue, status:reportStateLabel(row.state,row.overdue)
      }));
      for(const row of entries){
        const item=el('div',row.overdue?'missing-report-row report-overdue':'missing-report-row'),info=el('div');
        info.append(el('strong','',row.name),el('small','muted',row.date));
        item.append(info,el('span','missing-report-state',row.status));list.append(item);
      }
      if(entries.length){
        const exportError=line('');exportError.hidden=true;exportError.setAttribute('role','alert');
        const exportButton=button('Exporter en PNG',async()=>{
          exportButton.disabled=true;exportError.hidden=true;
          try{
            const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris'}).format(new Date());
            const total=entries.length+' rapport'+(entries.length>1?'s':'');
            await downloadMissingReports(entries,total+' · '+formatDay(day)+(failures?' · Liste partielle':''),day);
          }catch{
            exportError.textContent='L’export PNG a échoué. Réessaie le téléchargement.';exportError.hidden=false;
          }finally{exportButton.disabled=false;}
        });
        heading.append(exportButton);missing.append(exportError);
      }
      if(failures)missing.append(button('Actualiser la liste',chooseAgain));
    }catch(err){if(live()){status.textContent=err.message||'La liste des ambassadeurs est indisponible.';card.append(button('Réessayer le chargement',chooseAgain));}}
    return;
  }
  const person={id:selectedPromoter.id,name:selectedPromoter.name};
  const personApi=(action,input)=>api(action,{...input,promoter_id:person.id});
  const selected=el('div','assigned-promoter');selected.append(el('strong','',person.name),button('Changer d’ambassadeur',chooseAgain));host.append(selected);
  const board=el('div','today-board');host.append(board);
  const todayInParis=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(preview&&!previewRows) {
    const today=todayInParis();
    previewRows=['todo','open','closed'].map((state,index)=>{
      const date=new Date(today+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-index);
      const day=date.toISOString().slice(0,10);
      const locations=[{gi_store_id:null,terminal:'preview',terminal_label:'Lieu de démonstration'}];
      const segments=[{shift_id:'preview-am',day,start_datetime:'08:00:00',end_datetime:'12:00:00'},
        {shift_id:'preview-pm',day,start_datetime:'13:00:00',end_datetime:'17:00:00'}];
      return {assignment_ref:'d:'+day,day,state,promoter_id:person.id,promoter_name:person.name,
        terminal:'preview',terminal_label:'Lieu de démonstration',locations,segments,day_plan:{day,locations,segments},
        can_open:state!=='closed',can_edit:state==='closed'};
    });
  }
  const currentContext={...context,selectedPromoter:person,previewRows};
  const back=()=>renderTerrain(root,currentContext);
  const boardApi=preview?async()=>{
    const today=todayInParis();
    return {today,assignments:previewRows.filter(row=>row.day===today&&row.state!=='closed'),
      previous:previewRows.filter(row=>row.day<today&&row.state!=='closed'),
      completed:previewRows.filter(row=>row.day<=today&&row.state==='closed')};
  }:personApi;
  function demoSession(row,correcting) {
    if(!row.previewSession) {
      let published=null;
      if(row.state==='closed') {
        const answers={};
        for(const field of report.config.fields||[]) {
          if(!field.required)continue;
          if(field.options?.length)answers[field.key]=field.type==='multiselect'?[field.options[0].value]:field.options[0].value;
          else if(field.type==='boolean')answers[field.key]=true;
        }
        published={summary:{approached:20,qualified:10,accompanied:0,leaflets:10,
          needs:report.config.needs?.length?[{need:report.config.needs[0].value,quantity:10}]:[],destinations:[]},answers};
      }
      row.previewSession={id:crypto.randomUUID(),config:report.config,assignment_day:row.day,
        terminal:row.terminal,terminal_label:row.terminal_label,collection_mode:'shift_report',
        reporting_unit:'day',day_plan:row.day_plan,report_revision:0,status:row.state==='closed'?'closed':'open',
        draft_rev:0,report_draft:published,entries:[],started_at:new Date().toISOString()};
      row.session_id=row.previewSession.id;
    }
    if(!correcting)return row.previewSession;
    row.previewCorrection||={...row.previewSession,edit_mode:'correction',draft_rev:0,
      correction_base_revision:row.previewSession.report_revision,correction_saved:false,
      report_draft:JSON.parse(JSON.stringify(row.previewSession.report_draft))};
    return row.previewCorrection;
  }
  function openRow(row,correcting=false) {
    if(!live())return;
    const target=preview?previewRows.find(item=>item.assignment_ref===row.assignment_ref):row;
    const previewSession=preview?demoSession(target,correcting):undefined;
    if(preview&&!correcting)target.state='open';
    return renderReport(root,{...context,api:personApi,onExit:back,selectedAssignment:target,previewSession,correcting,
      onAssignmentComplete:preview?({input})=>{
        target.state='closed';target.can_open=false;target.can_edit=true;
        target.previewSession={...target.previewSession,status:'closed',
          report_revision:target.previewSession.report_revision+(correcting?1:0),
          report_draft:JSON.parse(JSON.stringify({summary:input.summary,answers:input.answers}))};
        target.previewCorrection=null;
      }:undefined
    },person,chooseAgain);
  }
  return renderTodayBoard(board,{report,api:boardApi,promoter:person,isCurrent:live,onOpen:row=>openRow(row),onCorrect:row=>openRow(row,true)});
}

async function renderReport(root, {api, report, preview = false, previewSession, onExit, ui = {}, selectedAssignment, onAssignmentComplete, correcting=false}, promoter, chooseAgain) {
  const host = el('div', 'terrain');
  async function leaveTo(destination) {
    if(busy||!live())return;
    host.inert=true;
    try {await journalDraft?.flush?.();await destination();}
    finally {host.inert=false;}
  }
  const leaveReport=()=>leaveTo(onExit);
  const header = reportHeader(report, preview, selectedAssignment&&onExit?leaveReport:onExit);
  if(selectedAssignment&&onExit)header.querySelector('button').textContent='Mes rapports journaliers';
  let switchPerson;
  if (promoter) {
    const name = el('strong', '', promoter.name);
    switchPerson = chooseAgain ? button('Changer d’ambassadeur',selectedAssignment?()=>leaveTo(chooseAgain):chooseAgain) : null;
    host.append(header, actions(name, ...(switchPerson ? [switchPerson] : [])));
  } else {
    host.append(header);
  }
  const message = el('p', 'status');
  message.setAttribute('role', 'status');
  const body = el('div', 'terrain-content');
  host.append(message, body);
  root.replaceChildren(host);
  const live = () => root.contains(host);
  const identity = ui.storageKey || ui.userId || '';
  const personKey = promoter ? ':promoter:' + promoter.id : '';
  const cache = localJournal(!preview && identity ? 'field-reporting:v1:' + identity + ':' + report.slug + personKey : '');
  const pendingKey=selectedAssignment?(correcting?'pending-correction:':'pending:')+selectedAssignment.assignment_ref:'pending';
  let session = preview ? previewSession || null : null, shifts = [], planning = null, screen = 'main', pending = cache.get(pendingKey);
  const olderRequest=selectedAssignment&&!correcting&&cache.get('pending');
  if(!pending&&olderRequest&&(
    (selectedAssignment.session_id&&olderRequest.input?.session_id===selectedAssignment.session_id)||
    String(olderRequest.input?.shift_id)===selectedAssignment.assignment_ref)) {
    pending=olderRequest;cache.put(pendingKey,pending);cache.put('pending',null);
  }
  if(!pending&&selectedAssignment&&!correcting) {
    const segments=selectedAssignment.day_plan?.segments||selectedAssignment.segments||[];
    const previous=cache.findPending(request=>
      (selectedAssignment.session_id&&request.input?.session_id===selectedAssignment.session_id)||
      (['start','open_assignment'].includes(request.action)&&segments.some(segment=>String(segment.shift_id)===String(request.input?.assignment_ref||request.input?.shift_id))));
    if(previous){pending=previous.request;cache.put(pendingKey,pending);cache.put(previous.suffix,null);}
  }
  let busy = false, loaded = false, complete = false;
  let comment = '';
  let journalDraft = null;
  let draft = {};
  const effectiveConfig = () => session?.config || report.config || {};
  const scheduledPlaces = () => usesPlanningLocations({...report, config: effectiveConfig()});
  const isExtime = report.slug === 'extime-hospitality';
  const draftKey = () => session ? 'answers:' + session.id : 'survey:' + (report.published_version || report.version || 1);
  const saveDraft = () => cache.put(draftKey(), draft);

  async function load() {
    if (!live()) return;
    body.replaceChildren(line('Chargement du rapport…'));
    try {
      if(!preview&&selectedAssignment) {
        loaded=true;
        if(correcting) {
          session=await api('edit_report',{session_id:selectedAssignment.session_id});
          if(!live())return;
          if(!session||session.edit_mode!=='correction'||session.id!==selectedAssignment.session_id)
            throw Error('Ce rapport ne peut pas être corrigé. Actualise tes rapports journaliers.');
        } else if(pending){
          if(selectedAssignment.session_id)session=await api('resume',{slug:report.slug,session_id:selectedAssignment.session_id});
          paint();return;
        } else if(selectedAssignment.session_id) {
          session=await api('resume',{slug:report.slug,session_id:selectedAssignment.session_id});
          if(!live())return;
          if(!session) {
            message.textContent='Ce rapport est déjà envoyé ou indisponible à la saisie. Actualise tes rapports journaliers.';
            body.replaceChildren(actions(button('Mes rapports journaliers',leaveReport)));return;
          }
          if(session.status==='closed'){session=null;complete=true;comment='Rapport déjà envoyé.';paint();return;}
        } else {
          send('open_assignment',{slug:report.slug,assignment_ref:selectedAssignment.assignment_ref,
            request_id:crypto.randomUUID()});return;
        }
      } else if (!preview) session = await api('resume', {slug: report.slug});
      if (!live()) return;
      if (effectiveConfig().mode === 'shift') {
        if (!session) {
          if (!preview) {
            const input = {slug:report.slug};
            if (isExtime) input.with_planning = true;
            const result = await api('shifts', input);
            shifts = Array.isArray(result) ? result : result.available;
            planning = result.planning || null;
          } else if (scheduledPlaces() && report.preview_locations?.length) {
            shifts = report.preview_locations.map(place => ({
              id: 'preview-' + place.id, label: 'Créneau de démonstration · ' + place.store,
              terminal: planningLocationKey(effectiveConfig(), place, report.preview_locations), terminal_label: place.store, gi_store_id:place.id
            }));
          } else {
            shifts = [{id: 'preview', label: 'Créneau de démonstration', ...(scheduledPlaces()
              ? {terminal:'preview',terminal_label:'Lieu de démonstration'} : {})}];
          }
          if (preview && isExtime && scheduledPlaces()) {
            const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
            planning = {today, days:[]};
            const demoDay = (shift, offset) => {
              const date = new Date(today + 'T00:00:00Z');
              date.setUTCDate(date.getUTCDate() + offset);
              return {...shift, day:date.toISOString().slice(0,10), source:'daily',
                id:offset ? shift.id + ':' + offset : shift.id, requires_date_confirmation:offset !== 0};
            };
            shifts = [demoDay(shifts[0],-1), ...shifts.map(shift => demoDay(shift,0)), demoDay(shifts[shifts.length-1],1)];
          }
        }
      }
      loaded = true;
      draft = cache.get(draftKey()) || {};
      paint();
    } catch (err) {
      if (!live()) return;
      message.textContent = err.message || 'Le rapport est indisponible.';
      body.replaceChildren(actions(button('Réessayer le chargement', load)));
    }
  }

  function previewResult(action, input) {
    if (action === 'start') {
      const shift = shifts.find(s => String(s.id) === String(input.shift_id));
      return {id: crypto.randomUUID(), terminal: shift?.terminal || input.terminal, terminal_label: shift?.terminal_label, assignment_day:shift?.day, collection_mode:input.collection_mode || 'events', draft_rev:0, report_draft:null,
        entries: [], config: report.config, started_at: new Date().toISOString()};
    }
    if (action === 'entry') return {id: input.request_id, metric_slug: input.metric_slug, payload: input.payload, created_at: new Date().toISOString()};
    return {id: session?.id || input.request_id, status: 'closed'};
  }

  async function replay() {
    if (busy || !pending) return;
    busy = true;
    const request = pending;
    paint();
    try {
      const {action, input} = request;
      const result = preview ? previewResult(action, input) : await api(action, input);
      if (action === 'start' || action === 'open_assignment') {
        session = result; session.entries ||= []; screen = 'main'; draft = cache.get(draftKey()) || {};
        if(selectedAssignment)selectedAssignment.session_id=session.id;
        comment = session.collection_mode === 'shift_report' ? '' : 'Shift démarré.';
        if(session.status==='closed') {session=null;complete=true;comment='Rapport déjà envoyé.';}
      } else if (action === 'entry') {
        if (session?.id === input.session_id && result && !session.entries.some(row => row.id === result.id)) session.entries.push(result);
        comment = 'Activité enregistrée.'; screen = 'main';
      } else {
        const previousKey = action === 'finish' || action === 'correct_report' ? 'answers:' + input.session_id : 'survey:' + (input.published_version || report.published_version || 1);
        cache.put(previousKey, null);
        if (action === 'finish' || action === 'correct_report') {
          journalDraft?.clear();
          cache.put((action==='correct_report'?'shift-correction:':'shift-report:') + input.session_id,null);
          journalDraft = null;
        }
        session = null; draft = {}; complete = true;onAssignmentComplete?.({action,input,result});
        comment = preview ? (action==='correct_report'?'Correction simulée. Aucun rapport réel n’a été modifié.':'Simulation terminée.') : action==='correct_report'?'Correction enregistrée.':action === 'finish' && !input.summary ? 'Shift terminé. Le bilan a été enregistré.' : 'Rapport envoyé.';
      }
      cache.put(pendingKey, null); pending = null;
      busy = false;
      paint();
    } catch (err) {
      busy = false;
      const code = Number(err.status);
      if ([400, 403, 404, 409, 422].includes(code)) {
        cache.put(pendingKey, null); pending = null;
        if (request.action === 'finish' || request.action === 'correct_report') {
          screen = 'finish';
          // A retry may happen after returning from the board, before a journal exists.
          // Keep the rejected payload visible instead of replacing it with another version.
          if(request.input.summary&&session&&!journalDraft) {
            const correction=request.action==='correct_report';
            cache.put((correction?'shift-correction:':'shift-report:')+session.id,{
              data:{summary:request.input.summary,answers:request.input.answers||{}},rev:request.input.draft_rev,
              ...(correction?{baseRevision:request.input.correction_base_revision}:{})
            });
            journalDraft=shiftDraft(session,cache,preview?null:api,live);
          }
          if (request.input.summary && code === 409) journalDraft?.conflict();
        }
        comment = err.message || 'Vérifie la saisie puis réessaie.';
      } else {
        comment = (err.message || 'Connexion interrompue.') + ' La saisie est en attente de confirmation.';
      }
      paint();
    }
  }

  function send(action, input) {
    if (busy || pending || !live()) return;
    pending = {action, input};
    cache.put(pendingKey, pending);
    replay();
  }

  function startCard() {
    const card = section('Prendre mon poste');
    const terminals = effectiveConfig().terminals || [];
    const fromPlanning = scheduledPlaces();
    if (isExtime) card.append(line('Choisis ton créneau d’hier, d’aujourd’hui ou de demain, selon la date à Paris. Le lieu est repris du planning GI.'));
    if (preview && fromPlanning && !report.preview_locations?.length) {
      card.append(line(report.preview_location_error ? 'Planning GI indisponible. Cet aperçu utilise un lieu fictif.' : 'Cet aperçu utilise un lieu fictif pour la démonstration.'));
    }
    if (!shifts.length) {
      if (planning) showShiftPlanning(card, planning);
      else card.append(line(isExtime ? 'Aucun créneau GI disponible pour ton compte entre hier et demain.' : 'Aucun créneau GI disponible pour ton compte aujourd’hui.'));
      card.append(actions(button('Actualiser mes créneaux', load)));
      return card;
    }
    const today = isExtime && planning?.today;
    const picker = select(shifts.map(s => ({value: s.id, label: shiftText(s, today)})), 'Sélectionner mon créneau');
    let terminalInput, dateCheck;
    const needsConfirmation = shift => isExtime && (shift.requires_date_confirmation === true || (today && shift.day && shift.day !== today));
    const termArea = el('div', 'form-grid');
    const feedback = el('p', 'status');
    feedback.setAttribute('role', 'alert');
    function choose() {
      const chosen = shifts.find(s => String(s.id) === picker.value);
      termArea.replaceChildren();
      terminalInput = null;
      dateCheck = null;
      start.disabled = false;
      feedback.textContent = '';
      if (!chosen) return;
      if (fromPlanning) {
        termArea.append(el('strong', '', 'Lieu du planning GI'), line(chosen.terminal_label || 'Lieu GI à vérifier avec le responsable de la campagne.'));
        if (chosen.source === 'daily') termArea.append(el('p','muted span-all','Affectation journalière · horaires non renseignés dans GI.'));
        if (needsConfirmation(chosen) && chosen.terminal_label) {
          dateCheck = el('input');
          dateCheck.type = 'checkbox';
          const confirm = el('label','choice span-all');
          confirm.append(dateCheck, el('span','','Je confirme que cette saisie concerne le ' + formatDay(chosen.day) + ' à ' + chosen.terminal_label + '.'));
          termArea.append(confirm);
          start.disabled = true;
          dateCheck.addEventListener('change', () => { start.disabled = !dateCheck.checked; });
        }
        return;
      } else if (terminals.length) {
        terminalInput = select(terminals, 'Sélectionner le terminal');
        if (terminals.some(t => t.value === chosen.terminal)) terminalInput.value = chosen.terminal;
      } else if (chosen.terminal) {
        terminalInput = el('input'); terminalInput.readOnly = true; terminalInput.value = chosen.terminal;
      } else {
        terminalInput = el('input'); terminalInput.placeholder = 'Saisir le terminal du shift'; terminalInput.maxLength = 80;
      }
      termArea.append(labelled('Terminal', terminalInput));
    }
    const start = button('Démarrer mon shift', () => {
      if (!picker.value) { feedback.textContent = 'Sélectionne ton créneau GI.'; picker.focus(); return; }
      if (fromPlanning) {
        const chosen = shifts.find(s => String(s.id) === picker.value);
        if (!chosen?.terminal || !chosen.terminal_label) { feedback.textContent = 'Le lieu de ce créneau doit être rattaché à un point GI avant le démarrage.'; return; }
        const input = {slug:report.slug, shift_id:picker.value, request_id:crypto.randomUUID()};
        if (isExtime) input.collection_mode = 'shift_report';
        if (needsConfirmation(chosen)) {
          if (!dateCheck?.checked) { feedback.textContent = 'Confirme la date et le lieu du créneau.'; dateCheck?.focus(); return; }
          input.confirmed_day = chosen.day;
          input.confirmed_store_id = chosen.gi_store_id;
        }
        send('start', input);
        return;
      }
      const terminal = terminalInput?.value.trim();
      if (!terminal) { feedback.textContent = 'Renseigne le terminal du shift.'; terminalInput?.focus(); return; }
      send('start', {slug: report.slug, shift_id: picker.value, terminal, request_id: crypto.randomUUID()});
    }, 'primary');
    const sameDay = today ? shifts.filter(s => s.day === today) : [];
    if (shifts.length === 1) picker.value = String(shifts[0].id);
    else if (sameDay.length === 1) picker.value = String(sameDay[0].id);
    picker.addEventListener('change', choose);
    choose();
    const controls = actions(start);
    if (isExtime && !preview) controls.append(button('Actualiser mes créneaux', load));
    card.append(labelled('Créneau planifié', picker), termArea, feedback, controls);
    return card;
  }

  function contact(outcome) {
    const card = section(outcomeLabels[outcome]);
    const cfg = effectiveConfig();
    let destinations = [], store, need;
    if (cfg.needs?.length) {
      need = select(cfg.needs, 'Choisir le besoin principal');
      card.append(labelled('Besoin principal', need));
    }
    const recommended = destinationPicker(cfg, session.terminal, false, result => { destinations = result; });
    card.append(recommended.node);
    if (outcome === 'accompanied') {
      card.append(destinationPicker(cfg, session.terminal, true, result => {store = result;}).node);
    }
    const feedback = el('p', 'status');
    feedback.setAttribute('role', 'alert');
    card.append(feedback, actions(button('Annuler', () => { screen = 'main'; paint(); }), button('Enregistrer le contact', () => {
      if (need && !need.value) {feedback.textContent = 'Choisis le besoin principal.'; need.focus(); return;}
      if (recommended.unfinished()) { feedback.textContent = 'Ajoute la destination conseillée ou efface ta sélection.'; return; }
      if (outcome === 'accompanied' && !store) { feedback.textContent = 'Renseigne la boutique où le passager a été accompagné.'; return; }
      const payload = {outcome, destinations};
      if (need?.value) payload.need = need.value;
      if (store) payload.store = store;
      send('entry', {session_id: session.id, request_id: crypto.randomUUID(), metric_slug: 'contact', payload});
    }, 'primary')));
    return card;
  }

  function livePanel() {
    const card = section('Suivi du shift');
    const counts = journal(session);
    const started = new Date(session.started_at);
    const timing = Number.isNaN(started.getTime()) ? '' : session.assignment_day
      ? ' · Saisie ouverte le ' + started.toLocaleString('fr-FR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'})
      : ' · Début à ' + started.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
    const terminalLabel = session.terminal_label || (effectiveConfig().terminals || []).find(t => t.value === session.terminal)?.label || session.terminal;
    if (isExtime && session.assignment_day) card.append(line('Date du créneau · ' + formatDay(session.assignment_day)));
    card.append(line((scheduledPlaces() ? 'Lieu du planning GI · ' : 'Terminal · ') + terminalLabel + timing));
    const metrics = el('div', 'kpi-grid');
    for (const [key, label] of [['approached','Approchés'], ['qualified','Qualifiés'], ['accompanied','Accompagnés'], ['leaflets','Leaflets']]) {
      const tile = el('div', 'kpi');
      tile.append(el('strong', '', String(counts[key])), el('span', '', label)); metrics.append(tile);
    }
    card.append(metrics, el('h3', '', 'Enregistrer un passager'), line('À la fin du contact, choisis une seule issue. Un accompagnement compte aussi comme échange qualifié et comme approche.'));
    const capture = el('div', 'actions contact-actions');
    Object.entries(outcomeLabels).forEach(([outcome, label]) => capture.append(button(label, () => {
      comment = '';
      if (outcome === 'approach') {
        send('entry', {session_id: session.id, request_id: crypto.randomUUID(), metric_slug: 'contact', payload: {outcome}});
      } else {
        screen = outcome; paint();
      }
    }, outcome === 'approach' ? 'primary' : 'secondary')));
    card.append(capture, el('h3', '', 'Leaflets distribués'));
    const qty = el('input');
    qty.type = 'number'; qty.min = 1; qty.max = 99999; qty.step = 1; qty.value = 1; qty.inputMode = 'numeric';
    const error = el('p', 'status');
    error.setAttribute('role', 'alert');
    card.append(labelled('Quantité distribuée', qty), actions(button('Ajouter les leaflets', () => {
      const n = qty.valueAsNumber;
      if (!Number.isSafeInteger(n) || n <= 0 || n > 99999) { error.textContent = 'Saisis une quantité entière de 1 à 99 999.'; qty.focus(); return; }
      send('entry', {session_id: session.id, request_id: crypto.randomUUID(), metric_slug: 'leaflets', payload: {quantity:n}});
    })), error, actions(button('Passer au bilan de fin de shift', () => { screen = 'finish'; comment = ''; paint(); })));
    return card;
  }

  function paint() {
    if (!live()) return;
    if (switchPerson) switchPerson.disabled = busy;
    message.textContent = comment;
    message.hidden = !comment;
    if (pending) {
      const card = section(busy ? 'Enregistrement en cours…' : 'Saisie à confirmer');
      card.append(line(requestLabel(pending.action)));
      if (!busy) card.append(line('Vérifie la connexion, puis renvoie cette même saisie. Son identifiant est conservé.'), actions(button('Réessayer la synchronisation', replay, 'primary')));
      body.replaceChildren(card); return;
    }
    if (!loaded) return;
    if (complete) {
      const card = section(preview ? 'Aperçu terminé' : correcting?'Correction enregistrée':'Enregistrement confirmé');
      if(preview)card.append(line('Pour enregistrer un rapport, sélectionne ton nom puis ta journée dans la collecte réelle.'));
      card.append(actions(button(selectedAssignment?'Mes rapports journaliers':report.config?.mode === 'shift' ? 'Voir mes créneaux' : 'Nouvelle réponse', () => {
        if(selectedAssignment)return leaveReport();
        complete = false; screen = 'main'; comment = ''; load();
      })));
      body.replaceChildren(card); return;
    }
    if (effectiveConfig().mode !== 'shift') {
      body.replaceChildren(questionnaire(effectiveConfig(), null, draft, saveDraft, answers => {
        send('submit', {slug: report.slug, published_version: report.published_version, request_id: crypto.randomUUID(), answers});
      }, null, false)); return;
    }
    if (!session) {
      if(selectedAssignment) {
        body.replaceChildren(actions(button('Actualiser mes rapports',leaveReport)));return;
      }
      body.replaceChildren(startCard()); return;
    }
    if (isExtime && session.collection_mode === 'shift_report') {
      if (!journalDraft || journalDraft.sessionId !== session.id) {
        journalDraft = shiftDraft(session,cache,preview ? null : api,live);
      }
      const terminal = session.terminal_label || (effectiveConfig().terminals || []).find(t => t.value === session.terminal)?.label || session.terminal;
      body.replaceChildren(shiftForm(effectiveConfig(),session,terminal,formatDay,journalDraft,
        payload => send(correcting?'correct_report':'finish',{session_id:session.id,...payload,...(correcting?{request_id:crypto.randomUUID()}:{})}), async () => {
          if (!window.confirm('Remplacer le brouillon de cet onglet par la version enregistrée du rapport ?')) return;
          const current = await api(correcting?'edit_report':'resume',correcting?{session_id:session.id,discard_stale:true}:{slug:report.slug,...(selectedAssignment?{session_id:session.id}:{})});
          if (!live()) return;
          journalDraft.clear(); journalDraft = null;
          if (!current || current.id !== session.id) { session=null; complete=!current; await load(); }
          else { session=current; paint(); }
        },{preview}));
      return;
    }
    if (screen === 'finish') {
      body.replaceChildren(questionnaire(effectiveConfig(), session.terminal, draft, saveDraft,
        answers => send('finish', {session_id: session.id, answers}),
        () => { screen = 'main'; paint(); }, true)); return;
    }
    body.replaceChildren(screen === 'main' ? livePanel() : contact(screen));
  }
  await load();
}
