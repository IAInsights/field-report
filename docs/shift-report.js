import {el, button, actions, select, labelled, line, categories, shopCategories, availableDestinations, feedbackFields} from './field-controls.js?v=20261130-report1';
import {dailySchedule,dailyPlaces} from './today-board.js?v=20261201-daily1';

const MAX = 2147483647;
const emptyReport = () => ({summary:{approached:'',qualified:'',accompanied:'',leaflets:'',needs:[],destinations:[]},answers:{}});
const clone = value => JSON.parse(JSON.stringify(value));
const same = (a,b) => {
  const sorted = (key,value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])) : value;
  return JSON.stringify(a,sorted) === JSON.stringify(b,sorted);
};

// A draft revision belongs to one report (or its unpublished correction). Serialize writes so a late acknowledgement
// can never replace edits typed while the preceding request was in flight.
export function shiftDraft(session, cache, api, live) {
  const correcting=session.edit_mode==='correction';
  const baseRevision=correcting?session.correction_base_revision:undefined;
  const key = (correcting?'shift-correction:':'shift-report:') + session.id;
  const saved = session.report_draft || emptyReport();
  const local = api && cache.get(key);
  let rev = session.draft_rev || 0;
  const raw = clone(local?.data || saved);
  const data = {
    summary:{...emptyReport().summary,...raw.summary},
    answers:raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers) ? raw.answers : {}
  };
  data.summary.needs = Array.isArray(data.summary.needs)
    ? data.summary.needs.filter(row=>row && typeof row.need==='string') : [];
  data.summary.destinations = Array.isArray(data.summary.destinations)
    ? data.summary.destinations.filter(row=>row && (typeof row.destination==='string' || (row.destination && typeof row.destination==='object'))) : [];
  let dirty = Boolean(local) && !same(data,saved);
  let conflicted = Boolean(session.correction_stale) || (dirty && (local.rev !== rev || (correcting && local.baseRevision !== baseRevision)));
  let timer, flight, stopped = false, retryable = false, notify = () => {};
  const savedMessage=correcting?'Brouillon de correction enregistré.':'Brouillon enregistré.';
  let message = conflicted ? 'Une autre version de ce rapport a été enregistrée.' : dirty ? 'Brouillon conservé dans cet onglet.' : correcting&&!session.correction_saved?'Version envoyée chargée.':session.report_draft?savedMessage:'';
  const update = text => { message=text; if (live()) notify(); };
  const persist = () => { if (api) cache.put(key,{data:clone(data),rev,...(correcting?{baseRevision}:{})}); };
  function conflict() {
    conflicted = true;retryable=false;
    clearTimeout(timer);
    update('Une autre version de ce rapport a été enregistrée.');
  }
  function schedule() {
    clearTimeout(timer);
    if (api && !stopped && !conflicted) timer=setTimeout(save,1000);
  }
  function changed() {
    dirty=true;retryable=false;
    if (!api) {session.report_draft=clone(data);return;}
    persist();
    if (!conflicted) update('Modifications en cours d’enregistrement…');
    schedule();
  }
  function save() {
    if (stopped || conflicted || !dirty || !api || flight) return;
    retryable=false;
    update('Enregistrement du brouillon…');
    const snapshot = clone(data);
    const expected = rev;
    flight = (async () => {
      try {
        const result = await api(correcting?'save_report_correction':'save_report_draft',{
          session_id:session.id,draft_rev:expected,...(correcting?{correction_base_revision:baseRevision}:{}),...snapshot
        });
        rev=result.draft_rev;
        dirty=!same(data,snapshot);
        // Another view of the same shift may already own the journal.
        if (live()) {
          if (dirty) persist(); else cache.put(key,null);
        }
        update(dirty ? 'Modifications en cours d’enregistrement…' : savedMessage);
        if (dirty) schedule();
      } catch (err) {
        if (Number(err.status)===409) conflict();
        else {retryable=true;update('Brouillon dans cet onglet. La sauvegarde en ligne reste à confirmer.');}
      } finally { flight=null; }
    })();
  }
  if (dirty && !conflicted) schedule();
  return {
    sessionId:session.id, data, correcting, baseRevision,
    get message() {return message;}, get conflicted() {return conflicted;}, get retryable() {return retryable;}, retry:save,
    watch(listener) {notify=listener;listener();},
    changed, conflict,
    async prepare() {
      clearTimeout(timer);
      if (flight) await flight;
      clearTimeout(timer);
      if (conflicted) return null;
      return rev;
    },
    async flush() {
      clearTimeout(timer);
      if (flight) await flight;
      clearTimeout(timer);
      while (dirty && !conflicted && !stopped && api) {
        save();
        if (flight) await flight;
        if (retryable) break;
      }
      clearTimeout(timer);
      return !dirty && !conflicted;
    },
    clear() {stopped=true;clearTimeout(timer);cache.put(key,null);}
  };
}

function quantity(title, value, write, placeholder='0') {
  const input=el('input');
  input.type='number'; input.inputMode='numeric'; input.step='1'; input.min='0'; input.max=String(MAX);
  input.value=value ?? ''; input.placeholder=placeholder;
  input.setAttribute('aria-label',title);
  input.addEventListener('input',()=>write(input.value === '' ? '' : input.valueAsNumber));
  return {input,node:labelled(title,input)};
}
const validCount = n => Number.isSafeInteger(n) && n>=0 && n<=MAX;
const numberOrZero = n => n === '' || n == null ? 0 : n;

function part(title) {
  const node=el('section','shift-report-section');
  node.append(el('h3','',title));
  return node;
}

export function shiftForm(config, session, place, formatDay, journal, submit, reload, {preview=false}={}) {
  const daily=session.reporting_unit==='day'||Boolean(session.day_plan);
  const correcting=session.edit_mode==='correction';
  const activityTitle=daily?'Activité de la journée':'Activité du shift';
  const data = journal.data;
  const summary = data.summary;
  const card = el('section','panel shift-report');
  const header = el('header','shift-report-head');
  header.append(el('h2','',daily?'Rapport de la journée':'Rapport de shift'));
  const context=[session.assignment_day && formatDay(session.assignment_day),daily?dailyPlaces(session)||place:place].filter(Boolean);
  if (context.length) header.append(line(context.join(' · ')));
  const schedule=daily&&dailySchedule(session);
  if(schedule)header.append(line(schedule));
  if(daily)header.append(line('Renseigne les totaux de toute la journée, pour l’ensemble des horaires affichés.'));
  card.append(header);
  if (preview) {
    const notice=el('p','notice','Mode démonstration. Les réponses et corrections restent dans cet aperçu. Pour enregistrer un vrai rapport, choisis ton nom puis ta journée dans la collecte.');
    notice.setAttribute('role','note');
    card.append(notice);
  }
  if(correcting) {
    const notice=el('p','notice','Correction d’un rapport envoyé. La date et les lieux sont conservés. Le rapport publié reste inchangé jusqu’à « Enregistrer la correction ».');
    notice.setAttribute('role','note');card.append(notice);
  }
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if (session.assignment_day && session.assignment_day<today) {
    const note=el('p','notice','Rapport d’une journée passée : renseigne les chiffres et les observations de la date indiquée ci-dessus.');
    note.setAttribute('role','note');
    card.append(note);
  }
  const form=el('form','shift-report-form');
  form.noValidate=true;
  const error=el('p','notice error');
  error.hidden=true;error.setAttribute('role','alert');
  const change=()=>{error.hidden=true;journal.changed();};
  const activity=part(activityTitle);
  const metrics=el('div','report-counts');
  const counts={};
  const countErrors={};
  let activityErrors={};
  const breakdown=el('div','report-breakdown');
  const breakdownTitle=el('h4','','Répartition des passagers approchés');
  const breakdownStatus=el('div');
  breakdownStatus.setAttribute('role','status');
  const breakdownHint=el('p','report-breakdown-hint');
  const shares=el('dl','report-shares');
  const shareValues=['Approches seules','Échanges qualifiés sans accompagnement','Accompagnés en boutique'].map(label=>{
    const row=el('div'), value=el('dd');
    row.append(el('dt','',label),value);
    shares.append(row);
    return value;
  });
  const percent=new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:1});
  breakdownStatus.append(breakdownHint,shares);
  breakdown.append(breakdownTitle,breakdownStatus);
  function updateActivity(requireAll=false) {
    const {approached,qualified,accompanied}=summary;
    const approachLimit=validCount(approached) ? approached : MAX;
    const qualifiedLimit=validCount(qualified) ? qualified : MAX;
    counts.qualified.max=counts.leaflets.max=String(approachLimit);
    counts.accompanied.max=String(Math.min(approachLimit,qualifiedLimit));

    const errors={};
    for (const [key,input] of Object.entries(counts)) {
      const value=summary[key], missing=value==='' || value==null;
      if (input.validity?.badInput || (!missing && !validCount(value))) {
        errors[key]='Saisis un nombre entier entre 0 et '+input.max+'.';
      } else if (missing) {
        if (requireAll) errors[key]='Renseigne les quatre totaux '+(daily?'de la journée':'du shift')+', avec 0 si besoin.';
      } else if (key==='accompanied' && qualifiedLimit<=approachLimit && value>qualifiedLimit) {
        errors[key]='Les accompagnements dépassent le nombre d’échanges qualifiés ('+qualifiedLimit+' maximum).';
      } else if (key!=='approached' && value>approachLimit) {
        const subject={qualified:'Les échanges qualifiés',accompanied:'Les accompagnements',leaflets:'Les leaflets distribués'};
        errors[key]=subject[key]+' dépassent le nombre de passagers approchés ('+approachLimit+' maximum).';
      }
      const message=errors[key] || '';
      input.setAttribute('aria-invalid',String(Boolean(message)));
      if (countErrors[key].textContent!==message) countErrors[key].textContent=message;
    }
    const validPassengers=[approached,qualified,accompanied].every(validCount) &&
      !errors.approached && !errors.qualified && !errors.accompanied;
    shares.hidden=!validPassengers;
    breakdownHint.hidden=validPassengers;
    if (validPassengers) {
      [approached-qualified,qualified-accompanied,accompanied].forEach((n,i)=>{
        const text=approached ? n+' · '+percent.format(n/approached) : '0';
        if (shareValues[i].textContent!==text) shareValues[i].textContent=text;
      });
    } else {
      const hint=errors.approached || errors.qualified || errors.accompanied
        ? 'Corrige les totaux des passagers pour afficher la répartition.'
        : 'Renseigne les trois totaux de passagers pour afficher la répartition.';
      if (breakdownHint.textContent!==hint) breakdownHint.textContent=hint;
    }
    activityErrors=errors;
    return errors;
  }
  const needTotal=el('p','report-balance');
  function balance() {
    if (!config.needs?.length || !validCount(summary.qualified) ||
      (validCount(summary.approached) && summary.qualified>summary.approached)) {needTotal.textContent='';return;}
    const sum=summary.needs.reduce((a,item)=>a+numberOrZero(item.quantity),0);
    const left=summary.qualified-sum;
    needTotal.textContent=left===0 ? 'Répartition complète.' : left>0
      ? left+' échange'+(left===1?'':'s')+' à répartir.' : 'La répartition dépasse le nombre d’échanges qualifiés.';
  }
  for (const [key,label] of [['approached','Passagers approchés'],['qualified','Dont échanges qualifiés'],['accompanied','Dont accompagnés en boutique'],['leaflets','Leaflets distribués']]) {
    const field=quantity(label,summary[key],n=>{summary[key]=n;updateActivity();balance();updateStoreBalance();change();},'0');
    const group=el('div','report-count-field');
    const note=el('small','report-count-error');
    note.id='shift-'+session.id+'-'+key+'-error';
    note.setAttribute('aria-live','polite');
    field.input.setAttribute('aria-describedby',note.id);
    field.input.setAttribute('aria-required','true');
    counts[key]=field.input;countErrors[key]=note;
    group.append(field.node,note);metrics.append(group);
  }
  updateActivity();
  activity.append(metrics,breakdown);form.append(activity);

  const needInputs=new Map();
  if (config.needs?.length) {
    const needs=part('Demandes des passagers');
    needs.append(line('Répartis les échanges qualifiés selon le besoin principal.'));
    const fields=el('div','report-needs');
    for (const need of config.needs) {
      const label=need.label;
      const row=()=>summary.needs.find(n=>n.need===need.value);
      const field=quantity(label,row()?.quantity,n=>{
        const current=row();
        if (current) current.quantity=n; else summary.needs.push({need:need.value,quantity:n});
        change();balance();
      });
      fields.append(field.node);needInputs.set(need.value,field.input);
    }
    needs.append(fields,needTotal);form.append(needs);balance();
  }

  const places=part('Destinations et boutiques');
  const scoped=availableDestinations(config,daily?null:session.terminal);
  const hasStores=scoped.some(item=>item.isStore);
  const table=el('div','report-destinations');
  const editors=[];
  const storeBalance=el('p','report-store-balance');
  storeBalance.setAttribute('role','status');
  const fillStore=button('Affecter le reste à cette boutique',()=>{
    if (fillStore.hidden) return;
    summary.destinations[0].accompanied=summary.accompanied;
    editors[0].accompanied.value=String(summary.accompanied);
    editors[0].accompanied.focus();
    updateStoreBalance();change();
  },'secondary');
  function isShop(destination) {
    if (typeof destination==='string') return scoped.some(d=>d.value===destination && d.isStore);
    return Boolean(destination?.label?.trim() && shopCategories.has(destination.category));
  }
  function updateStoreBalance() {
    const target=summary.accompanied;
    const rows=summary.destinations;
    fillStore.hidden=true;
    let message='';
    if (activityErrors.approached || activityErrors.qualified || activityErrors.accompanied) {
      message='Corrige les totaux de passagers dans « '+activityTitle+' ».';
    } else if (!validCount(target)) {
      message='Renseigne le nombre de passagers accompagnés dans « '+activityTitle+' ».';
    } else if (rows.some((row,i)=>!validCount(numberOrZero(row.accompanied)) || editors[i]?.accompanied.validity?.badInput)) {
      message='Saisis un nombre entier positif ou nul dans « Accompagnements » pour chaque boutique.';
    } else {
      const assigned=rows.reduce((sum,row)=>sum+numberOrZero(row.accompanied),0);
      const left=target-assigned;
      const tally=assigned+' sur '+target+' en boutique. ';
      if (left>0) {
        message=tally+'Encore '+left+' passager'+(left===1?'':'s')+' à répartir. '+
          (rows.length?'Complète « Accompagnements » ou ajoute une destination.':'Ajoute une destination et renseigne « Accompagnements ».');
        fillStore.hidden=!(rows.length===1 && isShop(rows[0].destination));
      } else if (left<0) {
        const excess=-left;
        message=tally+'Retire '+excess+' accompagnement'+(excess===1?'':'s')+' dans les lignes par boutique ou corrige le total '+(daily?'de la journée.':'du shift.');
      } else if (target===0) {
        message='Aucun accompagnement à répartir.';
      } else if (rows.some(row=>row.accompanied>0 && !isShop(row.destination))) {
        message=tally+'Précise la boutique d’arrivée de chaque accompagnement.';
      } else {
        message=tally+'Répartition complète.';
      }
    }
    if (storeBalance.textContent!==message) storeBalance.textContent=message;
  }
  function redraw() {
    table.replaceChildren(); editors.length=0;
    summary.destinations.forEach((row,i)=>{
      const outer=el('fieldset','report-destination');
      const legend=el('legend','','Destination '+(i+1));
      outer.append(legend);
      const top=el('div','report-destination-fields');
      const nodeFor={};
      const manual=typeof row.destination==='object' && row.destination!==null;
      if (scoped.length) {
        const opts=scoped.map((d,index)=>({value:String(index),label:d.label}));
        if (!hasStores) opts.push({value:'manual',label:'Autre boutique accompagnée'});
        const where=select(opts,'Choisir une destination');
        const index=scoped.findIndex(d=>d.value===row.destination);
        where.value=manual?'manual':index>=0?String(index):'';
        where.addEventListener('change',()=>{
          row.destination=where.value==='manual'?{label:'',category:''}:scoped[Number(where.value)]?.value || '';
          if (!where.value) row.destination='';
          change();redraw();
        });
        nodeFor.pick=where;top.append(labelled('Destination',where));
      }
      if (manual) {
        const name=el('input');name.value=row.destination.label || '';name.maxLength=100;
        name.placeholder='Nom de la boutique ou du lieu';
        name.addEventListener('input',()=>{row.destination.label=name.value;updateStoreBalance();change();});
        const category=select(scoped.length?categories.filter(c=>shopCategories.has(c.value)):categories);
        category.value=row.destination.category || '';
        category.addEventListener('change',()=>{row.destination.category=category.value;updateStoreBalance();change();});
        top.append(labelled('Nom',name),labelled('Catégorie',category));
        nodeFor.name=name;nodeFor.category=category;
      }
      const volumes=el('div','report-destination-volumes');
      const recommended=quantity('Recommandations',row.recommended,n=>{row.recommended=n;change();});
      const accompanied=quantity('Accompagnements',row.accompanied,n=>{row.accompanied=n;updateStoreBalance();change();});
      nodeFor.recommended=recommended.input;nodeFor.accompanied=accompanied.input;
      volumes.append(recommended.node,accompanied.node);
      const remove=button('Retirer',()=>{summary.destinations.splice(i,1);change();redraw();},'ghost');
      remove.setAttribute('aria-label','Retirer la destination '+(i+1));
      volumes.append(remove);outer.append(top,volumes);table.append(outer);editors.push(nodeFor);
    });
    updateStoreBalance();
  }
  const add=button('Ajouter une destination',()=>{
    summary.destinations.push({destination:scoped.length?'':{label:'',category:''},recommended:'',accompanied:''});
    change();redraw();const last=editors[editors.length-1];(last.pick || last.name)?.focus();
  });
  redraw();
  places.append(line('Une recommandation est un conseil donné. Pour un passager conduit sur place, renseigne « Accompagnements » dans la ligne de sa boutique d’arrivée.'),storeBalance,table,actions(add,fillStore));
  form.append(places);

  const qual=part(daily?'Observations de la journée':'Observations de fin de shift');
  const questions=feedbackFields(config,daily?null:session.terminal,data.answers,change,true);
  qual.append(questions.node);form.append(qual);
  const submitButton=el('button','btn btn-primary',correcting?'Enregistrer la correction':preview?'Terminer l’aperçu':'Envoyer le rapport');submitButton.type='submit';
  const status=el('small','report-save-state');
  const restore=button('Recharger le brouillon enregistré',async()=>{
    try {await reload();} catch(err) {fail(err.message || 'Chargement impossible.');}
  });
  const retry=button('Réessayer la sauvegarde',journal.retry);
  journal.watch(()=>{
    status.textContent=journal.message;
    restore.hidden=!journal.conflicted;retry.hidden=!journal.retryable;
    submitButton.disabled=journal.conflicted;
  });
  form.append(error,actions(submitButton,restore,retry,status));
  function fail(text,input) {error.textContent=text;error.hidden=false;input?.focus();}
  let sending=false;
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (sending || journal.conflicted) return;
    const output={};
    const errors=updateActivity(true);
    for(const [key,input] of Object.entries(counts)){
      if (errors[key]) return fail(errors[key],input);
      output[key]=summary[key];
    }
    output.needs=[];
    for(const [need,input] of needInputs){
      const n=numberOrZero(summary.needs.find(item=>item.need===need)?.quantity);
      if(input.validity?.badInput || !validCount(n)) return fail('Vérifie les quantités par besoin.',input);
      if(n) output.needs.push({need,quantity:n});
    }
    if(needInputs.size && output.needs.reduce((a,item)=>a+item.quantity,0)!==output.qualified)
      return fail('La somme des demandes doit correspondre au nombre d’échanges qualifiés.',needInputs.values().next().value);
    output.destinations=[];
    const used=new Set();
    for(const [i,row] of summary.destinations.entries()){
      const controls=editors[i];
      const recommended=numberOrZero(row.recommended),accompanied=numberOrZero(row.accompanied);
      if(!validCount(recommended) || controls.recommended.validity?.badInput || recommended>output.qualified)
        return fail('Vérifie les recommandations pour cette destination. Elles ne peuvent pas dépasser les échanges qualifiés.',controls.recommended);
      if(!validCount(accompanied) || controls.accompanied.validity?.badInput)
        return fail('Vérifie le nombre d’accompagnements pour cette destination.',controls.accompanied);
      let destination=row.destination,store=false,key;
      if(!recommended && !accompanied && (typeof destination==='string'?!destination:!destination.label?.trim()&&!destination.category)) continue;
      if(typeof destination==='string'){
        const item=scoped.find(d=>d.value===destination);
        if(!item) return fail('Sélectionne la destination.',controls.pick);
        store=item.isStore===true;key='catalog:'+destination;
      }else{
        const label=destination.label?.trim(),category=destination.category;
        if(!label || !category) return fail('Complète le nom et la catégorie de la destination.',label?controls.category:controls.name);
        if(scoped.length && recommended) return fail('Pour une recommandation, sélectionne une destination du catalogue.',controls.recommended);
        destination={label,category};store=shopCategories.has(category);key='manual:'+category+':'+label.toLocaleLowerCase('fr');
      }
      if(!recommended && !accompanied) return fail('Indique un volume ou retire cette destination.',controls.recommended);
      if(used.has(key)) return fail('Regroupe les quantités de cette destination sur une seule ligne.',controls.pick || controls.name);
      if(accompanied && !store) return fail('Les accompagnements sont réservés aux boutiques et points de restauration.',controls.accompanied);
      used.add(key);output.destinations.push({destination,recommended,accompanied});
    }
    if(output.destinations.reduce((a,item)=>a+item.accompanied,0)!==output.accompanied) {
      updateStoreBalance();
      return fail(storeBalance.textContent,editors[0]?.accompanied || add);
    }
    const {values,error:answerError,control}=questions.read();
    if(answerError) return fail(answerError,control);
    sending=true;form.inert=true;submitButton.disabled=true;
    try {
      const rev=await journal.prepare();
      if(rev!==null) submit({draft_rev:rev,...(correcting?{correction_base_revision:journal.baseRevision}:{}),summary:output,answers:values});
    } finally {sending=false;form.inert=false;submitButton.disabled=journal.conflicted;}
  });
  card.append(form);return card;
}
