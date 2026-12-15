import {usesPlanningLocations, planningLocationKey} from './planning.js?v=20261130-terminals1';

// Administration des rapports. L'API vérifie les droits indépendamment de l'interface.
const fieldTypes = {
  text: 'Texte court', textarea: 'Texte long', number: 'Nombre', counter: 'Compteur',
  quantity: 'Quantité', radio: 'Choix unique', select: 'Liste déroulante',
  multiselect: 'Choix multiples', boolean: 'Oui / Non', store: 'Boutique'
};
const categories = {
  duty_free: 'Duty Free', fashion: 'Mode', relay: 'Relay', food_beverage: 'Restauration',
  lounge: 'Lounge', retail: 'Autre commerce', service: 'Service', other: 'Autre'
};
const numericTypes = ['number', 'counter', 'quantity'];
const choiceTypes = ['radio', 'select', 'multiselect', 'store'];
const fieldKey = /^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/;
const reportSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const copy = value => JSON.parse(JSON.stringify(value));
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const option = (value, label, selected) =>
  `<option value="${esc(value)}" ${String(selected) === String(value) ? 'selected' : ''}>${esc(label)}</option>`;
const opts = (items, selected) => Object.entries(items).map(([v,l]) => option(v,l,selected)).join('');
const empty = (title, detail) => `<div class="empty-state"><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>`;
const slugify = (text, sep = '-') => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,sep).replace(new RegExp('^'+sep+'|'+sep+'$','g'),'');
const normalize = text => slugify(text);
const current = new WeakMap();
const checked = value => value ? 'checked' : '';
const byId = (rows, id) => rows.find(row => String(row.id) === String(id));
const isPublished = report => Number(report.published_version) > 0;
const modeText = report => report.config?.mode === 'shift' ? 'Suivi de shift' : 'Questionnaire';
export function promoterListUrl(report) {
  return report.id && report.slug === 'extime-hospitality' && report.config?.mode === 'shift'
    ? '?view=editor&id=' + encodeURIComponent(report.id) + '#promoteurs' : '';
}
const promoterLink = report => {
  const url = promoterListUrl(report);
  return url ? `<a class="btn secondary" href="${esc(url)}">Voir les promoteurs</a>` : '';
};
const msg = err => err?.message || 'La demande a échoué. Réessaie dans quelques instants.';
const action = (name, label, cls = 'secondary', extra = '') =>
  `<button type="button" class="btn ${cls}" data-action="${name}" ${extra}>${esc(label)}</button>`;
const ic = name => `<span data-icon="${name}" aria-hidden="true"></span>`;
const iconButton = (name, label, icon, extra = '') =>
  `<button type="button" class="btn ghost icon-btn" data-action="${name}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${ic(icon)}</button>`;
const withIcon = (name,label,icon,cls='primary') =>
  `<button type="button" class="btn ${cls}" data-action="${name}">${ic(icon)}<span>${esc(label)}</span></button>`;
const field = (label, html, cls='') => `<label class="form-field ${cls}"><span>${esc(label)}</span>${html}</label>`;
const textInput = (attr,value,extra='') => `<input ${attr} type="text" value="${esc(value)}" ${extra}>`;
const numInput = (attr,value,extra='') => `<input ${attr} type="number" value="${esc(value)}" ${extra}>`;
const statePill = r => isPublished(r)
  ? '<span class="status-pill published"><i></i>Publié</span>'
  : '<span class="status-pill draft"><i></i>Brouillon</span>';
const logoMark = r => (r.slug === 'extime-hospitality' || r.title?.toUpperCase().startsWith('EXTIME')) ? 'EXTIME' : '';
function paintIcons(node, ui) {
  if (!ui?.icon) return;
  for (const slot of node.querySelectorAll('[data-icon]:empty')) {
    const result = ui.icon(slot.dataset.icon, 18);
    if (result) slot.append(result);
  }
}
function formDialog(parent, {title, body, accept, initial, submit}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog-card admin-dialog';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<form><h2>${esc(title)}</h2><div class="form-grid">${body}</div>
    <p class="notice error" role="alert" hidden></p><div class="actions">
    <button type="button" class="btn secondary" data-cancel>Annuler</button>
    <button class="btn primary" type="submit">${esc(accept)}</button></div></form>`;
  parent.append(dialog);
  const form = dialog.querySelector('form');
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
      await submit(new FormData(form));
      dialog.close();
    } catch (err) {
      const error = form.querySelector('[role=alert]');
      error.textContent = msg(err);
      error.hidden = false;
    } finally { button.disabled = false; }
  });
  dialog.showModal();
  if (initial) dialog.querySelector(initial)?.focus();
  return dialog;
}
function gallery(root, ctx, reports) {
  const {onNavigate, copyLink, preview, api, ui} = ctx;
  let filter = 'all', search = '';
  const extra=ctx.zurichCard;
  const total=reports.length+Number(!!extra);
  const published = reports.filter(isPublished).length+Number(!!extra);
  const drafts = total-published;
  const metric = (label,value,icon) => `<article class="metric-card">${ic(icon)}<strong class="metric-value">${value}</strong><span class="metric-label">${label}</span></article>`;
  root.innerHTML = `<header class="admin-intro"><div><p class="eyebrow">Administration</p><h1>Formulaires terrain</h1>
    <p>Crée tes formulaires terrain et gère les accès de tes équipes.</p></div>
    <div class="actions">${withIcon('results','Rapports reçus','chart','secondary')}${withIcon('new','Créer un rapport','plus')}</div></header>
    <div class="metrics-row">${metric('Rapports',total,'layers')}${metric('Publiés',published,'globe')}${metric('Brouillons',drafts,'file-text')}</div>
    <section class="admin-library"><div class="section-head"><h2>Bibliothèque de rapports</h2></div>
    <div class="toolbar"><label class="search-box">${ic('search')}<input type="search" aria-label="Rechercher un rapport" placeholder="Rechercher un rapport…"></label>
    <div class="filter-tabs" role="group" aria-label="Statut des rapports">
    ${[['all','Tous'],['published','Publiés'],['draft','Brouillons']].map(([key,v])=>`<button type="button" data-filter="${key}" aria-pressed="${key==='all'}">${v}</button>`).join('')}</div></div>
    <div class="report-grid"></div></section>`;
  function renderCards() {
    const grid = root.querySelector('.report-grid');
    if (!grid) return;
    const matched = reports.filter(r => (filter==='all'||(filter==='published')===isPublished(r)) && normalize(r.title+' '+r.slug).includes(normalize(search)));
    const includeZurich = extra && filter!=='draft' && normalize(extra.dataset.search).includes(normalize(search));
    grid.innerHTML = matched.map(r => {
      const shift = r.config?.mode==='shift', version = Number(r.published_version), art = logoMark(r);
      return `<article class="report-card" data-id="${esc(r.id)}"><div class="card-art kind-${shift?'extime':'survey'}" aria-hidden="true">
      <div class="art-orbit"></div><div class="art-line"></div><strong class="art-mark">${art || ic(shift?'activity':'clipboard-list')}</strong>
      </div><div class="card-body"><div class="card-heading"><span class="card-type">${modeText(r)}</span>${statePill(r)}</div>
      <h3><button type="button" class="card-title" data-action="edit">${esc(r.title)}</button></h3><p class="slug-label">/${esc(r.slug)}</p>
      <div class="card-meta">${r.config?.fields?.length || 0} question${r.config?.fields?.length===1?'':'s'}${version>0?' · Version '+version:''}</div>
      <p class="card-meta">${r.available_now===false&&isPublished(r)?'Collecte fermée':isPublished(r)?'Collecte ouverte':'Non publié'} · ${esc(r.available_from||'Sans début')} → ${esc(r.available_to||'Sans fin')}</p>
      <div class="actions">${withIcon('availability','Période de disponibilité','activity','secondary')}</div>
      <div class="card-actions">${isPublished(r)?action('collect',r.slug==='extime-hospitality'?'Ouvrir la collecte':'Ouvrir le formulaire','primary'):''}${action('edit','Modifier','secondary')}${promoterLink(r)}${iconButton('show','Aperçu du formulaire','eye')}
      ${iconButton('access','Gérer les accès','users')}${iconButton('duplicate','Dupliquer le rapport','copy')}
      ${isPublished(r)?iconButton('share','Copier le lien terrain','link'):''}</div></div></article>`;
    }).join('') || (includeZurich ? '' : empty(total?'Aucun résultat':'Ton premier rapport',total?'Modifie la recherche ou le filtre.':'Crée un rapport pour commencer la collecte.'));
    if(includeZurich)grid.append(extra);
    paintIcons(grid,ui);
  }
  root.querySelector('input[type=search]').addEventListener('input', e=>{ search=e.target.value; renderCards(); });
  root.onclick = async e => {
    const tab=e.target.closest('[data-filter]');
    if (tab) {
      filter=tab.dataset.filter;
      for(const t of root.querySelectorAll('[data-filter]')) t.setAttribute('aria-pressed',String(t===tab));
      renderCards(); return;
    }
    const btn=e.target.closest('[data-action]');
    if(!btn) return;
    const key=btn.dataset.action;
    if(key==='new') return onNavigate('editor');
    if(key==='results') return onNavigate('rapports');
    const r=byId(reports,btn.closest('[data-id]')?.dataset.id);
    if(!r) return;
    if(key==='edit'||key==='access') return onNavigate(key==='edit'?'editor':'access',r.id);
    if(key==='availability'){
      formDialog(root,{title:'Période de disponibilité',accept:'Enregistrer',initial:'[name=available_from]',
        body:field('Date de début',`<input type="date" name="available_from" value="${esc(r.available_from||'')}">`)+
          field('Date de fin',`<input type="date" name="available_to" value="${esc(r.available_to||'')}">`)+
          '<p class="muted span-all">Les dates sont incluses. Laisse une date vide pour ne pas limiter cette borne. Hors période, les promoteurs ne peuvent ni ouvrir ni envoyer le rapport.</p>',
        submit:async data=>{
          const from=String(data.get('available_from')||''),to=String(data.get('available_to')||'');
          if(from&&to&&from>to)throw Error('La date de début doit précéder la date de fin.');
          const saved=await api('set_availability',{id:r.id,available_from:from||null,available_to:to||null});
          Object.assign(r,saved);renderCards();ui.toast('Période enregistrée.');
        }});
      return;
    }
    if(key==='show') return preview(r);
    if(key==='collect') return onNavigate('terrain',r.slug);
    if(key==='share') return copyLink(r);
    if(key==='duplicate') {
      const suffix = '-copie';
      const candidate = r.slug.slice(0,70).replace(/-+$/,'')+suffix;
      let nextSlug = candidate, n=2;
      while(reports.some(a=>a.slug===nextSlug)) nextSlug=candidate+'-'+n++;
      formDialog(root,{title:'Dupliquer le rapport',accept:'Créer le brouillon',initial:'[name=title]',
        body:field('Nom du rapport',textInput('name="title"',r.title.slice(0,142)+' (copie)','required maxlength="150"'),'span-all')+
          field('Slug du rapport',textInput('name="slug"',nextSlug,'required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="80"'),'span-all'),
        submit:async data=>{
          const title=String(data.get('title')).trim(),slug=String(data.get('slug')).trim();
          if(!title || title.length>150 || slug.length>80 || !reportSlug.test(slug)) throw new Error('Renseigne un nom et un slug valides.');
          const saved=await api('duplicate',{id:r.id,slug,title});
          ui.toast('Brouillon créé.');
          onNavigate('editor',saved.id);
        }});
    }
  };
  renderCards(); paintIcons(root,ui);
}
function optionLines(rows) { return (rows||[]).map(r=>r.value+' | '+r.label).join('\n'); }
function parseLines(str) {
  return str.split('\n').filter(line=>line.trim()).map(line=>{
    const pos=line.indexOf('|');
    const label=(pos<0?line:line.slice(pos+1)).trim();
    return {value:pos<0?slugify(label,'_'):line.slice(0,pos).trim(),label};
  });
}
function findError(report) {
  const cfg=report.config;
  if(report.title.trim().length>150) return 'Le nom du rapport est limité à 150 caractères.';
  if(!report.title.trim()) return 'Renseigne le nom du rapport.';
  if(report.slug.length>80 || !reportSlug.test(report.slug)) return 'Le slug accepte des lettres minuscules, des chiffres et des tirets entre les mots.';
  function optionsError(items) {
    return items.some(x=>!x.value||!x.label) || new Set(items.map(x=>x.value)).size!==items.length;
  }
  for(const [i,f] of cfg.fields.entries()) {
    const prefix='Question '+(i+1)+' · ';
    if(f.label.trim().length>500)return prefix+'le libellé est limité à 500 caractères.';
    if(!f.label.trim()) return prefix+'renseigne le libellé.';
    if(!fieldKey.test(f.key) || ['constructor','prototype','__proto__'].includes(f.key)) return prefix+'utilise un identifiant qui commence par une lettre et contient des lettres, chiffres, tirets ou tirets bas.';
    if(cfg.fields.filter(x=>x.key===f.key).length>1) return prefix+'cet identifiant est déjà utilisé.';
    if((choiceTypes.includes(f.type) && f.type!=='store' && !f.options?.length) || optionsError(f.options||[]))
      return prefix+'renseigne des choix avec des codes uniques et un libellé.';
    if(['counter','quantity'].includes(f.type) && [f.min,f.max].some(x=>x!=null&&(!Number.isInteger(x)||x<0))) return prefix+'les bornes doivent être des nombres entiers positifs ou nuls.';
    if(f.min!=null && f.max!=null && f.min>f.max) return prefix+'le minimum dépasse le maximum.';
    if(f.maxChoices!=null && (!Number.isInteger(f.maxChoices)||f.maxChoices<1||f.maxChoices>(f.options||[]).length)) return prefix+'vérifie le nombre maximal de choix.';
    if(f.maxLength!=null && (!Number.isInteger(f.maxLength)||f.maxLength<1||f.maxLength>10000)) return prefix+'vérifie la limite de caractères.';
    if(f.visibleWhen) {
      const dep=cfg.fields.slice(0,i).find(x=>x.key===f.visibleWhen.field);
      if(!dep) return prefix+'la condition doit dépendre d’une question placée avant celle-ci.';
      if(f.visibleWhen.equals===''||f.visibleWhen.equals==null) return prefix+'complète la valeur de la condition.';
      if(dep.options?.length && !dep.options.some(o=>o.value===f.visibleWhen.equals)) return prefix+'la valeur conditionnelle ne figure plus dans les choix de la question source.';
    }
  }
  if(cfg.mode==='shift'){
    if(optionsError(cfg.terminals||[])) return 'Les terminaux doivent avoir chacun un code unique et un libellé.';
    if(optionsError(cfg.needs||[])) return 'Les motifs doivent avoir chacun un code unique et un libellé.';
    if(optionsError(cfg.destinations||[])) return 'Les destinations doivent avoir chacune un code unique et un libellé.';
    for(const d of cfg.destinations||[]) if(d.terminal && !usesPlanningLocations(report) && !cfg.terminals?.some(t=>t.value===d.terminal)) return 'Vérifie le terminal de la destination « '+d.label+' ».';
    if((cfg.campaign_ids||[]).some(n=>!Number.isSafeInteger(n)||n<1)) return 'Utilise des identifiants de campagne GI entiers et positifs.';
  }
  return '';
}
function newField(fields) {
  let n=fields.length+1;
  while(fields.some(f=>f.key==='question_'+n)) n++;
  return {key:'question_'+n,label:'Nouvelle question',type:'text',required:false};
}
function defaultReport() {
  return {title:'',slug:'',config:{mode:'survey',fields:[]},published_version:0,rev:0};
}
function conditionMarkup(f,fields,index) {
  if(!index) return '';
  const earlier=fields.slice(0,index), cond=f.visibleWhen||{}, dep=earlier.find(q=>q.key===cond.field);
  const selectDep=`<select data-prop="conditionField">${option('','Toujours afficher',cond.field)}
    ${earlier.map(q=>option(q.key,q.label,cond.field)).join('')}</select>`;
  let expected='';
  if(dep){
    let control;
    if(dep.type==='boolean') control=`<select data-prop="conditionValue">${option('true','Oui',cond.equals)}${option('false','Non',cond.equals)}</select>`;
    else if(dep.options?.length) control=`<select data-prop="conditionValue">${dep.options.map(o=>option(o.value,o.label,cond.equals)).join('')}</select>`;
    else if(numericTypes.includes(dep.type)) control=numInput('data-prop="conditionValue"',cond.equals,'step="any"');
    else control=textInput('data-prop="conditionValue"',cond.equals);
    expected=field('Réponse attendue',control);
  }
  return field('Afficher selon la réponse à',selectDep)+expected;
}
function fieldBody(f,fields,i) {
  const choices=choiceTypes.includes(f.type);
  return `<div class="field-body"><div class="form-grid">
  ${field('Libellé',textInput('data-prop="label"',f.label,'maxlength="500"'),'span-all')}
  ${field('Identifiant',textInput('data-prop="key"',f.key,'autocomplete="off" spellcheck="false" maxlength="80"'))}
  ${field('Type de réponse',`<select data-prop="type">${opts(fieldTypes,f.type)}</select>`)}
  ${choices?field(f.type==='store'?'Boutiques (si différentes du catalogue)':'Choix de réponse',`<textarea data-prop="options" rows="4" placeholder="code | Libellé">${esc(optionLines(f.options))}</textarea><small>Une ligne par choix, au format code | libellé.</small>`,'span-all'):''}
  ${numericTypes.includes(f.type)?field('Minimum',numInput('data-prop="min"',f.min,'step="any"'))+field('Maximum',numInput('data-prop="max"',f.max,'step="any"')):''}
  ${['text','textarea'].includes(f.type)?field('Limite de caractères',numInput('data-prop="maxLength"',f.maxLength,'min="1" step="1"')):''}
  ${f.type==='multiselect'?field('Nombre maximal de choix',numInput('data-prop="maxChoices"',f.maxChoices,'min="1" step="1"')):''}
  ${conditionMarkup(f,fields,i)}
  </div><label class="check-label"><input type="checkbox" data-prop="required" ${checked(f.required)}> Réponse obligatoire</label></div>`;
}
function editor(root,ctx,original) {
  const {api,ui,preview,copyLink,onNavigate}=ctx;
  let model=copy(original||defaultReport()), cfg=model.config;
  cfg.fields ||= [];
  let expanded=cfg.fields.length?-1:0, slugAuto=!model.id && !model.slug, dirty=false, busy=false;
  const publicationStatus=()=>!model.id?'Nouveau brouillon':!isPublished(model)?'Brouillon enregistré':model.rev>model.published_rev?'Modifications enregistrées à publier':'Version publiée à jour';
  const linkedToPromoters=ctx.section==='promoteurs' && Boolean(promoterListUrl(model));
  let error='', conflict=false, openCatalogue=linkedToPromoters;
  let locationCampaigns='', locationStatus='empty', locationRows=[], locationError='';
  let promoterRows=[], promoterStatus='empty', promoterError='';
  let locationTimer, locationSequence=0;
  const back=()=>!dirty || window.confirm('Quitter l’éditeur et abandonner les modifications non enregistrées ?');
  function note(text,isError=false) {
    error=isError?text:'';
    const box=root.querySelector('[data-notice]');
    if(!box) return;
    box.hidden=!text; box.textContent=text;
    box.classList.toggle('error',isError);
    if(isError && text) box.scrollIntoView?.({block:'nearest'});
  }
  function setDirty() {
    dirty=true;
    const status=root.querySelector('[data-draft-status]');
    if(status) status.textContent='Modifications à enregistrer';
  }
  function fieldsMarkup() {
    if(!cfg.fields.length) return empty('Aucune question','Ajoute la première question de ce rapport.');
    return cfg.fields.map((f,i)=>`<article class="field-row" data-field="${i}">
      <div class="field-head"><button type="button" data-action="expand" aria-expanded="${expanded===i}" class="field-toggle">
      <span class="field-number">${String(i+1).padStart(2,'0')}</span><span><strong data-field-heading>${esc(f.label||'Question sans nom')}</strong>
      <small>${esc(fieldTypes[f.type]||f.type)}${f.required?' · Obligatoire':''}</small></span></button><div class="actions">
      ${iconButton('up','Monter la question','arrow-up',i?'':'disabled')}${iconButton('down','Descendre la question','arrow-down',i===cfg.fields.length-1?'disabled':'')}
      ${iconButton('remove-field','Supprimer la question','trash-2')}</div></div>${expanded===i?fieldBody(f,cfg.fields,i):''}</article>`).join('');
  }
  function locationOptions(selected) {
    const terminals=cfg.terminals||[];
    if(!usesPlanningLocations(model))return option('','Tous les terminaux',selected)+
      terminals.map(t=>option(t.value,t.label,selected)).join('');
    const places=locationRows.map(loc=>({value:planningLocationKey(cfg,loc,locationRows),label:loc.store}));
    if(selected&&!places.some(p=>p.value===selected)){
      const prior=terminals.find(t=>t.value===selected);
      places.push({value:selected,label:prior?.label||'Lieu précédemment sélectionné ('+selected+')'});
    }
    return option('','Tous les lieux',selected)+places.map(p=>option(p.value,p.label,selected)).join('');
  }
  function paintLocations() {
    const target=root.querySelector('[data-planning-locations]');
    if(!target)return;
    const status={
      empty:'Renseigne les identifiants des campagnes GI pour voir leurs lieux.',
      invalid:'Vérifie les identifiants des campagnes GI.',
      loading:'Chargement des lieux du planning GI…',
      loaded:locationRows.length?'':'Aucun lieu dans le planning GI pour les campagnes sélectionnées.',
      error:'Liste des lieux indisponible. '+locationError
    };
    target.querySelector('[data-location-status]').textContent=status[locationStatus];
    const list=target.querySelector('ul');
    list.hidden=locationRows.length===0;
    list.innerHTML=locationRows.map(loc=>`<li><span>${esc(loc.store)}</span><small>ID GI ${esc(loc.id)}${loc.visible===false?' · Masqué dans GI':''}</small></li>`).join('');
    target.querySelector('[data-action=refresh-locations]').disabled=['empty','invalid','loading'].includes(locationStatus);
    for(const row of root.querySelectorAll('[data-destination]')){
      const d=cfg.destinations[Number(row.dataset.destination)];
      row.querySelector('[data-dprop=terminal]').innerHTML=locationOptions(d.terminal);
    }
  }
  function paintPromoters() {
    const target=root.querySelector('[data-planning-promoters]');
    if(!target)return;
    const status={
      empty:'Renseigne une campagne GI pour afficher son équipe.',
      invalid:'Vérifie les identifiants des campagnes GI.',
      loading:'Chargement des ambassadeurs du planning GI…',
      loaded:promoterRows.length ? promoterRows.length+' ambassadeur'+(promoterRows.length>1?'s':'')+' dans le planning.' : 'Aucun ambassadeur affecté dans le planning de ces campagnes.',
      error:'Liste des ambassadeurs indisponible. '+promoterError
    };
    target.querySelector('[data-promoter-status]').textContent=status[promoterStatus];
    const list=target.querySelector('ul');
    list.hidden=!promoterRows.length;
    list.innerHTML=promoterRows.map(p=>`<li class="${p.submitted_today===true?'promoter-submitted':p.working_today===true?'promoter-planned':''}"><span>${esc(p.name)}${p.submitted_today===true?' <strong class="status-pill">Rapport envoyé aujourd’hui</strong>':p.working_today===true?' <strong class="status-pill">Prévu aujourd’hui</strong>':''}</span><small>ID GI ${esc(p.id)}</small></li>`).join('');
    target.querySelector('[data-action=refresh-promoters]').disabled=['empty','invalid','loading'].includes(promoterStatus);
  }
  function fetchLocations({refresh=false,delay=0}={}) {
    if(!usesPlanningLocations(model)||!openCatalogue)return;
    const ids=cfg.campaign_ids||[], key=ids.join(',');
    if(!refresh && key===locationCampaigns){paintLocations();paintPromoters();return;}
    clearTimeout(locationTimer);
    const sequence=++locationSequence;
    locationCampaigns=key;locationRows=[];
    locationStatus=!ids.length?'empty':ids.every(id=>Number.isSafeInteger(id)&&id>0)?'loading':'invalid';
    promoterRows=[];promoterStatus=locationStatus;
    paintLocations();paintPromoters();
    if(locationStatus!=='loading')return;
    locationTimer=setTimeout(async()=>{
      if(sequence!==locationSequence||!ctx.active())return;
      if(model.slug==='extime-hospitality') {
        api('campaign_promoters',{campaign_ids:ids.slice()}).then(rows=>{
          if(sequence!==locationSequence||!ctx.active())return;
          promoterRows=rows;promoterStatus='loaded';paintPromoters();
        }).catch(err=>{
          if(sequence!==locationSequence||!ctx.active())return;
          promoterError=msg(err);promoterStatus='error';paintPromoters();
        });
      }
      try {
        const rows=await api('campaign_locations',{campaign_ids:ids.slice()});
        if(sequence!==locationSequence||!ctx.active())return;
        locationRows=rows;locationStatus='loaded';
      }catch(err){
        if(sequence!==locationSequence||!ctx.active())return;
        locationError=msg(err);locationStatus='error';
      }
      paintLocations();
    },delay);
  }
  function catalogueMarkup() {
    const terminals=cfg.terminals||[],dest=cfg.destinations||[];
    return `<details class="admin-panel" data-catalogue ${openCatalogue?'open':''}><summary>Paramètres terrain et planning GI</summary>
      <div class="form-grid">
      ${field('Identifiants des campagnes GI',textInput('data-setting="campaign_ids"',(cfg.campaign_ids||[]).join(', '),'placeholder="Ex. 125, 130"')+'<small>Sépare les identifiants par une virgule.</small>','span-all')}
      ${usesPlanningLocations(model)?`<section class="span-all planning-locations" data-planning-locations>
        <div class="section-head"><h3>Lieux du planning GI</h3>${action('refresh-locations','Actualiser les lieux')}</div>
        <p class="muted">Les lieux proviennent des créneaux de ces campagnes. L’ambassadeur voit le lieu de son créneau.</p>
        <p class="muted planning-status" data-location-status role="status" aria-live="polite"></p>
        <ul class="planning-location-list" aria-label="Lieux des campagnes sélectionnées" hidden></ul>
      </section>`:field('Terminaux',`<textarea data-setting="terminals" rows="3" placeholder="code | Libellé">${esc(optionLines(terminals))}</textarea><small>Une ligne par terminal.</small>`,'span-all')}
      ${model.slug==='extime-hospitality'?`<section class="span-all planning-locations" data-planning-promoters>
        <div class="section-head"><h3 id="promoteurs" tabindex="-1">Ambassadeurs du planning GI</h3>${action('refresh-promoters','Actualiser les ambassadeurs')}</div>
        <p class="muted">Avec le compte partagé, chaque ambassadeur sélectionne son nom avant d’ouvrir son créneau.</p>
        <div class="promoter-legend"><span class="legend-today">Jaune : prévu aujourd’hui, rapport à envoyer</span><span class="legend-submitted">Vert : rapport envoyé pour aujourd’hui</span></div>
        <p class="muted planning-status" data-promoter-status role="status" aria-live="polite"></p>
        <ul class="planning-location-list" aria-label="Ambassadeurs des campagnes sélectionnées" hidden></ul>
      </section>`:''}
      ${field('Motifs de demande',`<textarea data-setting="needs" rows="3" placeholder="code | Libellé">${esc(optionLines(cfg.needs))}</textarea><small>Une ligne par motif.</small>`,'span-all')}
      </div><div class="section-head"><h3>Destinations</h3>${action('add-destination','Ajouter une destination')}</div>
      <div class="destination-list">${dest.map((d,i)=>`<div class="field-row" data-destination="${i}"><div class="field-body"><div class="form-grid">
       ${field('Libellé',textInput('data-dprop="label"',d.label))}
       ${field('Code',textInput('data-dprop="value"',d.value))}
       ${field('Catégorie',`<select data-dprop="category">${opts(Object.hasOwn(categories,d.category)?categories:{...categories,[d.category||'other']:d.category||'Autre'},d.category)}</select>`)}
       ${field(usesPlanningLocations(model)?'Lieu du planning GI':'Terminal',`<select data-dprop="terminal">${locationOptions(d.terminal)}</select>`)}
      </div><div class="section-head"><label class="check-label"><input type="checkbox" data-dprop="isStore" ${checked(d.isStore)}> Accompagnement en boutique possible</label>
      ${iconButton('remove-destination','Supprimer la destination','trash-2')}</div></div></div>`).join('')||'<p class="muted">Aucune destination configurée.</p>'}</div></details>`;
  }
  function render() {
    root.innerHTML=`<header class="admin-intro"><div><button class="btn ghost back-link" type="button" data-action="back">${ic('arrow-left')} Mes rapports</button>
      <h1>${model.id?'Modifier le rapport':'Créer un rapport'}</h1><p>${model.id?esc(model.title):'Configure le formulaire que l’équipe utilisera sur le terrain.'}</p></div>
      <div class="actions">${withIcon('preview','Aperçu','eye','secondary')}${withIcon('save','Enregistrer','save','primary')}</div></header>
      <div data-notice role="alert" class="notice error" ${error?'':'hidden'}>${esc(error)}</div>
      ${conflict?action('reload','Recharger la version enregistrée'):''}
      <div class="editor-layout"><div class="editor-main"><section class="admin-panel"><h2>Informations du rapport</h2><div class="form-grid">
      ${field('Nom du rapport',textInput('data-model="title"',model.title,'placeholder="Nom du rapport" maxlength="150"'),'span-all')}
      ${field('Slug du rapport',textInput('data-model="slug"',model.slug,`maxlength="80" spellcheck="false" autocomplete="off" ${model.id?'readonly':''}`))}
      ${field('Mode de collecte',`<select data-model="mode">${option('survey','Questionnaire',cfg.mode)}${option('shift','Suivi de shift',cfg.mode)}</select>`)}
      </div></section>
      ${cfg.mode==='shift'?catalogueMarkup():''}
      <section class="admin-panel"><div class="section-head"><h2>${cfg.mode==='shift'?'Questions de fin de shift':'Questions du rapport'}</h2>
      <strong class="field-count">${cfg.fields.length}</strong></div><div class="field-list">${fieldsMarkup()}</div>
      ${withIcon('add-field','Ajouter une question','plus','secondary')}</section></div>
      <aside class="editor-aside"><section class="admin-panel"><div class="section-head"><h2>Publication</h2>${statePill(model)}</div>
      <p>${isPublished(model)?'Version '+Number(model.published_version)+' disponible pour les équipes.':'Publie le formulaire pour ouvrir la collecte.'}</p>
      <p data-draft-status class="muted">${dirty?'Modifications à enregistrer':publicationStatus()}</p>
      ${withIcon('publish',isPublished(model)?'Publier une version':'Publier le rapport','upload','primary')}
      ${isPublished(model)?withIcon('copy','Copier le lien','link','secondary'):''}</section>
      ${model.id?`<section class="admin-panel"><h2>Équipe terrain</h2>${promoterListUrl(model)?action('open-promoters','Voir les promoteurs'):''}${withIcon('access','Gérer les accès','users','secondary')}</section>`:''}
      </aside></div>`;
    paintIcons(root,ui);
    const catalogue=root.querySelector('[data-catalogue]');
    catalogue?.addEventListener('toggle',()=>{
      if(!catalogue.isConnected)return;
      openCatalogue=catalogue.open;
      if(openCatalogue)fetchLocations();
    });
    if(catalogue && openCatalogue)fetchLocations();
  }
  function showPromoters() {
    const heading=root.querySelector('[id=promoteurs]');
    if(!heading)return false;
    const catalogue=root.querySelector('[data-catalogue]');
    openCatalogue=true;
    catalogue.open=true;
    fetchLocations();
    heading.focus({preventScroll:true});
    heading.scrollIntoView?.({block:'start'});
    return true;
  }
  function collect(target,change) {
    const modelKey=target.dataset.model,setting=target.dataset.setting,dProp=target.dataset.dprop;
    if(modelKey){
      if(modelKey==='mode'){
        cfg.mode=target.value;
        if(cfg.mode==='shift' && original?.config.mode!=='shift')cfg.terminal_source='gi_schedule';
        setDirty();if(change)render();return;
      }
      model[modelKey]=target.value;
      if(modelKey==='title' && slugAuto) {
        model.slug=slugify(target.value).slice(0,80).replace(/-+$/,'');
        root.querySelector('[data-model=slug]').value=model.slug;
      }
      if(modelKey==='slug') slugAuto=false;
      setDirty(); return;
    }
    if(setting){
      if(setting==='campaign_ids'){
        cfg.campaign_ids=[...new Set(target.value.split(/[,;\s]+/).filter(Boolean).map(s=>/^\d+$/.test(s)?Number(s):NaN))];
        fetchLocations({delay:300});
      } else cfg[setting]=parseLines(target.value);
      setDirty(); 
      if(setting==='terminals' && change) {
        for(const row of root.querySelectorAll('[data-destination]')){
          const d=cfg.destinations[Number(row.dataset.destination)];
          row.querySelector('[data-dprop=terminal]').innerHTML=option('','Tous les terminaux',d.terminal)+(cfg.terminals||[]).map(t=>option(t.value,t.label,d.terminal)).join('');
        }
      }
      return;
    }
    if(dProp){
      const d=cfg.destinations[Number(target.closest('[data-destination]').dataset.destination)];
      d[dProp]=target.type==='checkbox'?target.checked:target.value; setDirty(); return;
    }
    const prop=target.dataset.prop;
    if(!prop) return;
    const idx=Number(target.closest('[data-field]').dataset.field),f=cfg.fields[idx];
    if(prop==='type'){
      const next=target.value;
      if(next!==f.type) {
        f.type=next;
        if(!choiceTypes.includes(next)) delete f.options;
        else f.options ||= [];
        if(!numericTypes.includes(next)){delete f.min;delete f.max;}
        if(next!=='multiselect')delete f.maxChoices;
        if(!['text','textarea'].includes(next))delete f.maxLength;
      }
      setDirty(); if(change)render(); return;
    }
    if(prop==='conditionField'){
      const dep=cfg.fields.slice(0,idx).find(q=>q.key===target.value);
      if(dep) f.visibleWhen={field:dep.key,equals:dep.type==='boolean'?true:dep.options?.[0]?.value??''};
      else delete f.visibleWhen;
      setDirty(); if(change)render(); return;
    }
    if(prop==='conditionValue'){
      const dep=cfg.fields.find(q=>q.key===f.visibleWhen?.field);
      f.visibleWhen.equals=dep?.type==='boolean'?target.value==='true':numericTypes.includes(dep?.type)&&target.value!==''?Number(target.value):target.value;
    } else if(prop==='options') f.options=parseLines(target.value);
    else if(['min','max','maxLength','maxChoices'].includes(prop)){
      if(target.value==='') delete f[prop]; else f[prop]=Number(target.value);
    } else if(prop==='key'){
      for(const q of cfg.fields)if(q.visibleWhen?.field===f.key)q.visibleWhen.field=target.value;
      f.key=target.value;
    } else {
      f[prop]=target.type==='checkbox'?target.checked:target.value;
      if(prop==='label') target.closest('[data-field]').querySelector('[data-field-heading]').textContent=f.label||'Question sans nom';
    }
    setDirty();
  }
  root.oninput=e=>{
    if(e.target.matches('input:not([type=checkbox]),textarea'))collect(e.target,false);
  };
  root.onchange=e=>{
    if(e.target.matches('select,input[type=checkbox],[data-setting=terminals]'))collect(e.target,true);
  };
  async function save() {
    model.title=model.title.trim(); model.slug=model.slug.trim();
    const problem=findError(model);
    if(problem) throw new Error(problem);
    if(model.id && !dirty)return;
    const payload={slug:model.slug,title:model.title,config:cfg};
    if(model.id) Object.assign(payload,{id:model.id,rev:model.rev});
    const saved=await api('save',payload);
    model=copy(saved); cfg=model.config; cfg.fields ||= []; dirty=false; slugAuto=false;
    return saved;
  }
  root.onclick=async e=>{
    const btn=e.target.closest('[data-action]');
    if(!btn||busy) return;
    const key=btn.dataset.action, idx=Number(btn.closest('[data-field]')?.dataset.field);
    if(key==='back'||key==='access'){
      if(back())onNavigate(key==='back'?'reports':'access',key==='access'?model.id:undefined);
      return;
    }
    if(key==='open-promoters'){showPromoters();return;}
    if(key==='refresh-locations'||key==='refresh-promoters'){fetchLocations({refresh:true});return;}
    if(key==='expand'){ expanded=expanded===idx?-1:idx; render();return;}
    if(key==='add-field'){
      cfg.fields.push(newField(cfg.fields));expanded=cfg.fields.length-1;setDirty();render();
      root.querySelector('[data-field="'+expanded+'"] [data-prop=label]')?.focus();return;
    }
    if(key==='remove-field'){
      if(cfg.fields.some(f=>f.visibleWhen?.field===cfg.fields[idx].key)) return note('Une autre question dépend de celle-ci. Modifie d’abord sa condition.',true);
      if(!window.confirm('Supprimer cette question du brouillon ?'))return;
      cfg.fields.splice(idx,1);expanded=-1;setDirty();render();return;
    }
    if(key==='up'||key==='down'){
      const to=idx+(key==='up'?-1:1);
      if(to<0||to>=cfg.fields.length)return;
      const list=cfg.fields.slice(); [list[idx],list[to]]=[list[to],list[idx]];
      if(list.some((f,i)=>f.visibleWhen&&!list.slice(0,i).some(x=>x.key===f.visibleWhen.field)))
        return note('La question source doit rester avant la question conditionnelle.',true);
      cfg.fields=list; expanded=expanded===idx?to:expanded===to?idx:expanded;setDirty();render();return;
    }
    if(key==='add-destination'){
      cfg.destinations ||= [];
      cfg.destinations.push({value:'',label:'',category:'retail',isStore:true,terminal:''});
      openCatalogue=true;setDirty();render();root.querySelector('.destination-list [data-destination]:last-child input')?.focus();return;
    }
    if(key==='remove-destination'){
      if(!window.confirm('Supprimer cette destination du brouillon ?'))return;
      cfg.destinations.splice(Number(btn.closest('[data-destination]').dataset.destination),1);
      openCatalogue=true;setDirty();render();return;
    }
    if(key==='preview'){
      const issue=findError(model); if(issue) return note(issue,true);
      const sample=copy(model);
      if(usesPlanningLocations(model) && locationStatus==='loaded' && locationCampaigns===(cfg.campaign_ids||[]).join(','))
        sample.preview_locations=copy(locationRows);
      if(model.slug==='extime-hospitality' && promoterStatus==='loaded' && locationCampaigns===(cfg.campaign_ids||[]).join(','))
        sample.preview_promoters=copy(promoterRows);
      return preview(sample);
    }
    if(key==='copy')return copyLink(model);
    if(key==='reload'){
      if(!dirty||window.confirm('Recharger le rapport et abandonner les modifications locales ?'))onNavigate('editor',model.id);
      return;
    }
    if(key!=='save'&&key!=='publish')return;
    if(key==='publish'&&cfg.mode==='shift'&&!(cfg.needs||[]).length)return note('Renseigne au moins un motif de demande pour les échanges qualifiés.',true);
    if(key==='publish'&&!cfg.fields.length&&cfg.mode==='survey')return note('Ajoute au moins une question avant de publier.',true);
    if(key==='publish'&&!window.confirm(isPublished(model)?'Publier cette nouvelle version pour les prochaines saisies ?':'Publier le rapport pour les équipes autorisées ?'))return;
    busy=true;btn.disabled=true;root.setAttribute('aria-busy','true');
    const previousInert=root.inert;root.inert=true;
    try{
      const created=!model.id;
      await save();
      if(key==='publish'){
        model=copy(await api('publish',{id:model.id,rev:model.rev}));cfg=model.config;
      }
      if(!root.isConnected || !ctx.active())return;
      ui.toast(key==='publish'?'Rapport publié.':'Brouillon enregistré.');
      if(created)onNavigate('editor',model.id);
      else {error='';conflict=false;render();}
    }catch(err){
      if(!root.isConnected || !ctx.active())return;
      const message=msg(err);
      conflict=Boolean(model.id)&&(/conflit|concurrent|revision|révision|version.*(?:modifi|périm)|recharg|conflict/i.test(message)||err?.status===409);
      error=conflict?'Une autre personne a modifié ce rapport. Tes changements locaux sont conservés. Recharge la dernière version avant de réessayer.':message;
      render();
    }finally{busy=false;root.inert=previousInert;root.removeAttribute('aria-busy');}
  };
  render();
  return linkedToPromoters && showPromoters();
}
async function access(root,ctx,report) {
  const {api,ui,onNavigate} = ctx;
  let people = await api('access', {id:report.id});
  if (!ctx.active()) return;
  let editing = null;
  let pending = false;
  let searchSequence = 0;
  let searchTimer;
  let selectedAccount = null;

  const normalizeEmail = email => String(email || '').trim().toLowerCase();
  const alreadyAuthorized = account => people.some(person =>
    person.user_id ? person.user_id === account.user_id :
      person.eligible !== false && normalizeEmail(person.email) === normalizeEmail(account.email)
  );

  function clearSearch() {
    clearTimeout(searchTimer);
    searchSequence++;
    selectedAccount = null;
  }

  function accountFields() {
    if (editing) {
      return field('Compte autorisé', textInput('name="account"',editing.email,'readonly'));
    }
    return `<div class="account-picker">
      <div class="account-results" data-results>
        ${field('Compte à autoriser','<select name="account_result" aria-describedby="account-search-status" disabled><option value="">Chargement des comptes…</option></select>')}
      </div>
      ${field('Filtrer par e-mail (facultatif)','<input type="search" name="account_search" maxlength="254" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="email" placeholder="Rechercher un compte…" aria-describedby="account-search-status">')}
      <p class="account-search-status muted" id="account-search-status" role="status" aria-live="polite">Chargement des comptes existants…</p>
      </div>`;
  }

  function bindSearch(form) {
    const search = form.querySelector('[name=account_search]');
    const select = form.querySelector('[name=account_result]');
    const status = form.querySelector('[role=status]');
    const promoter = form.querySelector('[name=promoter_id]');
    const submit = form.querySelector('[type=submit]');
    let candidates = [];

    function prepareQuery(query) {
      clearSearch();
      candidates = [];
      select.disabled = true;
      select.innerHTML = '<option value="">Sélectionner un compte…</option>';
      submit.disabled = true;
      promoter.value = '';
      root.querySelector('[data-error]').hidden = true;
      status.textContent = query ? 'Recherche en cours…' : 'Chargement des comptes existants…';
      return searchSequence;
    }

    async function showMatches(query,sequence) {
      if (sequence !== searchSequence || !ctx.active()) return;
      try {
        const found = await api('search_accounts', {id:report.id, query});
        if (sequence !== searchSequence || !ctx.active()) return;
        candidates = found.filter(account => account.user_id && account.email);
        if (!candidates.length) {
          status.textContent = query
            ? 'Aucun compte existant ne correspond à cette recherche.'
            : 'Aucun compte actif et confirmé disponible.';
          return;
        }
        select.innerHTML = '<option value="">Sélectionner un compte…</option>' +
          candidates.map((account,index) => {
            const allowed = alreadyAuthorized(account);
            return `<option value="${index}" ${allowed?'disabled':''}>${esc(account.email)}${allowed?' — déjà autorisé':''}</option>`;
          }).join('');
        select.disabled = candidates.every(alreadyAuthorized);
        if (candidates.length>=20) {
          status.textContent = 'Les 20 premiers résultats sont affichés. Précise le filtre pour retrouver un autre compte.';
        } else if (select.disabled) {
          status.textContent = 'Les comptes affichés ont déjà accès à ce rapport.';
        } else {
          status.textContent = 'Sélectionne le compte à autoriser dans la liste.';
        }
      } catch (err) {
        if (sequence !== searchSequence || !ctx.active()) return;
        status.textContent = 'Liste des comptes indisponible. ' + msg(err);
      }
    }

    search.addEventListener('input', () => {
      const query = search.value.trim();
      const sequence = prepareQuery(query);
      if (query.length===1) {
        status.textContent = 'Saisis un deuxième caractère pour filtrer, ou efface la recherche pour voir la liste.';
        return;
      }
      if (!query) {
        showMatches('',sequence);
        return;
      }
      searchTimer = setTimeout(()=>showMatches(query,sequence),275);
    });
    select.addEventListener('change', () => {
      const account = select.value === '' ? null : candidates[Number(select.value)];
      selectedAccount = account && !alreadyAuthorized(account) ? account : null;
      const suggested = selectedAccount?.promoter_id;
      promoter.value = suggested != null && Number.isSafeInteger(Number(suggested)) && Number(suggested)>0
        ? String(suggested) : '';
      submit.disabled = !selectedAccount;
    });
    search.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      if (!select.disabled) select.focus();
    });
    showMatches('',prepareQuery(''));
  }

  async function editingAccountId() {
    if (editing.user_id) return editing.user_id;
    const accounts = await api('search_accounts', {id:report.id,query:editing.email});
    const exact = accounts.filter(account =>
      account.user_id && normalizeEmail(account.email) === normalizeEmail(editing.email)
    );
    if (exact.length !== 1) {
      throw new Error('Le compte correspondant à cet accès est introuvable. Tu peux retirer cet accès depuis la liste.');
    }
    return exact[0].user_id;
  }

  function render() {
    clearSearch();
    root.innerHTML=`<header class="admin-intro"><div><button type="button" data-action="back" class="btn ghost back-link">${ic('arrow-left')} Mes rapports</button>
    <h1>Accès au rapport</h1><p>${esc(report.title)}</p></div><div class="actions">${promoterLink(report)}${action('editor','Modifier le rapport')}</div></header>
    <section class="admin-panel"><h2>${editing?'Modifier un accès':'Autoriser un ambassadeur'}</h2>
    <form class="access-form"><div class="form-grid">${accountFields()}
    ${field('Identifiant promoteur GI (facultatif)',numInput('name="promoter_id"',editing?.promoter_id,'min="1" step="1" placeholder="Identifiant GI"'))}</div>
    <div class="actions"><button class="btn primary" type="submit" ${editing?'':'disabled'}>${editing?'Enregistrer':'Accorder l’accès'}</button>
    ${editing?action('cancel','Annuler','secondary'):''}</div></form><p data-error class="notice error" role="alert" hidden></p></section>
    <section class="admin-panel"><div class="section-head"><h2>Comptes autorisés</h2><span class="field-count">${people.length}</span></div>
    ${people.length?`<div class="table-wrap"><table><thead><tr><th scope="col">Compte</th><th scope="col">Promoteur GI</th><th scope="col">Actions</th></tr></thead><tbody>
    ${people.map((p,i)=>`<tr data-person="${i}"><td>${esc(p.email)}</td><td>${p.promoter_id!=null?esc(p.promoter_id):'—'}</td><td><div class="actions">
    ${iconButton('edit-person','Modifier l’accès de '+p.email,'pencil')}${iconButton('remove-person','Retirer l’accès de '+p.email,'trash-2')}</div></td></tr>`).join('')}
    </tbody></table></div>`:empty('Aucun compte autorisé','Ajoute le compte qui doit accéder à ce rapport.')}</section>`;
    paintIcons(root,ui);
    const form = root.querySelector('form');
    if (!editing) bindSearch(form);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending || !form.reportValidity()) return;
      const account = editing || selectedAccount;
      if (!account || (!editing && alreadyAuthorized(account))) {
        return showError('Sélectionne un compte disponible dans les résultats.');
      }
      const raw = form.querySelector('[name=promoter_id]').value.trim();
      if (raw && (!Number.isSafeInteger(Number(raw)) || Number(raw)<1)) {
        return showError('Vérifie l’identifiant promoteur GI.');
      }
      await mutation(async () => ({
        id:report.id, user_id:editing ? await editingAccountId() : account.user_id,
        email:normalizeEmail(account.email), promoter_id:raw ? Number(raw) : null
      }), editing ? 'Accès modifié.' : 'Accès accordé.');
    });
  }

  function showError(message) {
    const error = root.querySelector('[data-error]');
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
  }

  async function mutation(getPayload,success) {
    pending = true;
    root.setAttribute('aria-busy','true');
    const controls = Array.from(root.querySelectorAll('button,input,select')).map(element => [element,element.disabled]);
    for (const [element] of controls) element.disabled = true;
    try {
      const payload = await getPayload();
      if (!ctx.active()) return;
      const updated = await api('set_access',payload);
      if (!ctx.active()) return;
      people = updated;
      editing = null;
      ui.toast(success);
      render();
    } catch (err) {
      if (ctx.active()) showError(msg(err));
    } finally {
      pending = false;
      if (ctx.active()) root.removeAttribute('aria-busy');
      for (const [element,disabled] of controls) element.disabled = disabled;
    }
  }

  root.onclick = async event => {
    const btn = event.target.closest('[data-action]');
    if (!btn || pending) return;
    const key = btn.dataset.action;
    if (key==='back' || key==='editor') {
      clearSearch();
      return onNavigate(key==='back'?'reports':'editor', key==='editor'?report.id:undefined);
    }
    if (key==='cancel') {
      editing=null;
      render();
      root.querySelector('[name=account_search]').focus();
      return;
    }
    const person = people[Number(btn.closest('[data-person]')?.dataset.person)];
    if (!person) return;
    if (key==='edit-person') {
      editing=person;
      render();
      root.querySelector('[name=promoter_id]').focus();
    }
    if (key==='remove-person' && window.confirm('Retirer à '+person.email+' l’accès à ce rapport ?')) {
      await mutation(async()=>({
        id:report.id,email:person.email,remove:true,
        ...(person.user_id ? {user_id:person.user_id} : {})
      }),'Accès retiré.');
    }
  };
  render();
}
export async function renderAdmin(root,ctx) {
  const token={};
  current.set(root,token);
  const active=()=>root.isConnected&&current.get(root)===token;
  ctx={...ctx,active};
  root.onclick=null; root.onchange=null;root.oninput=null;
  root.innerHTML='<p class="loading-state" role="status">Chargement des rapports…</p>';
  try {
    const reports=await ctx.api('reports',{});
    if(!active())return;
    if(ctx.view==='reports')return gallery(root,ctx,reports);
    const report=ctx.id ? byId(reports,ctx.id) : null;
    if(ctx.id&&!report)throw new Error('Ce rapport est introuvable ou inaccessible.');
    if(ctx.view==='editor')return editor(root,ctx,report);
    if(ctx.view==='access'&&report)return await access(root,ctx,report);
    throw new Error('Cette page est indisponible.');
  }catch(err){
    if(!active())return;
    root.innerHTML=`<section class="admin-panel"><h2>Accès à la page impossible</h2><p class="notice error" role="alert">${esc(msg(err))}</p>${action('retry','Réessayer')}${action('back','Mes rapports','ghost')}</section>`;
    root.onclick=e=>{
      const act=e.target.closest('[data-action]')?.dataset.action;
      if(act==='retry')renderAdmin(root,ctx);
      if(act==='back')ctx.onNavigate('reports');
    };
  }
}
