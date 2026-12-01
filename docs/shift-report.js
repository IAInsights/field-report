import {el, button, actions, labelled, line, feedbackFields} from './field-controls.js?v=20261201-observations1';
import {dailySchedule,dailyPlaces} from './today-board.js?v=20261201-daily1';

const MAX = 2147483647;
export const destinationCategories = [
  {value:'duty_free',label:'Duty Free'}, {value:'fashion',label:'Mode'},
  {value:'relay',label:'Relay'}, {value:'food_beverage',label:'Restauration'},
  {value:'lounge',label:'Lounges'}, {value:'other',label:'Autre'}
];
// Old reports keep their published payload until an explicit correction is sent.
// Only the editable copy is grouped into the current six-category form.
export function categoryDestinations(rows, config={}) {
  const grouped=new Map(destinationCategories.map(category=>[category.value,{category:category.value,accompanied:0}]));
  const invalid=new Set();
  for (const row of Array.isArray(rows)?rows:[]) {
    if (!row || typeof row!=='object') continue;
    const legacy=typeof row.destination==='string'
      ? config.destinations?.find(item=>item.value===row.destination) : row.destination;
    const category=grouped.has(row.category)?row.category:grouped.has(legacy?.category)?legacy.category:'other';
    const target=grouped.get(category), value=numberOrZero(row.accompanied);
    // Do not let invalid draft quantities cancel each other during grouping.
    if (!validCount(value)) {target.accompanied=value;invalid.add(category);}
    else if (!invalid.has(category)) target.accompanied+=value;
  }
  return [...grouped.values()];
}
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
    ? data.summary.destinations.filter(row=>row && (typeof row.category==='string' || typeof row.destination==='string' || (row.destination && typeof row.destination==='object'))) : [];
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
  const data=journal.data, summary=data.summary;
  summary.destinations=categoryDestinations(summary.destinations,config);
  const card=el('section','panel shift-report category-report');
  const header=el('header','shift-report-head');
  header.append(el('h2','',daily?'Rapport de la journée':'Rapport de shift'));
  const context=[session.assignment_day&&formatDay(session.assignment_day),daily?dailyPlaces(session)||place:place].filter(Boolean);
  if(context.length)header.append(line(context.join(' · ')));
  const schedule=daily&&dailySchedule(session);
  if(schedule)header.append(line(schedule));
  if(daily)header.append(line('Renseigne les totaux de toute la journée, pour l’ensemble des horaires affichés.'));
  card.append(header);
  if(preview) {
    const notice=el('p','notice','Mode démonstration. Les réponses et corrections restent dans cet aperçu. Pour enregistrer un vrai rapport, choisis ton nom puis ta journée dans la collecte.');
    notice.setAttribute('role','note');card.append(notice);
  }
  if(correcting) {
    const notice=el('p','notice','Correction d’un rapport envoyé. La date et les lieux sont conservés. Le rapport publié reste inchangé jusqu’à « Enregistrer la correction ».');
    notice.setAttribute('role','note');card.append(notice);
  }
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(session.assignment_day&&session.assignment_day<today) {
    const note=el('p','notice','Rapport d’une journée passée : renseigne les chiffres et les observations de la date indiquée ci-dessus.');
    note.setAttribute('role','note');card.append(note);
  }
  const form=el('form','shift-report-form');form.noValidate=true;
  const error=el('p','notice error');error.hidden=true;error.setAttribute('role','alert');
  const change=()=>{error.hidden=true;journal.changed();};
  const activity=part(activityTitle), metrics=el('div','report-counts');
  const counts={}, countErrors={}, countLimits={};
  let activityErrors={};
  const breakdown=el('div','report-breakdown');
  const breakdownTitle=el('h4','','Répartition des passagers approchés');
  const breakdownStatus=el('div');breakdownStatus.setAttribute('role','status');
  const breakdownHint=el('p','report-breakdown-hint');
  const shares=el('dl','report-shares');
  const shareValues=['Approches seules','Échanges qualifiés sans accompagnement','Dont accompagnés'].map(label=>{
    const row=el('div'),value=el('dd');row.append(el('dt','',label),value);shares.append(row);return value;
  });
  const percent=new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:1});
  breakdownStatus.append(breakdownHint,shares);breakdown.append(breakdownTitle,breakdownStatus);
  function updateActivity(requireAll=false) {
    const {approached,qualified,accompanied}=summary;
    const approachLimit=validCount(approached)?approached:MAX;
    const qualifiedLimit=validCount(qualified)?qualified:MAX;
    counts.qualified.max=counts.leaflets.max=String(approachLimit);
    counts.accompanied.max=String(Math.min(approachLimit,qualifiedLimit));
    const hints={
      approached:'Nombre entier positif ou nul.',
      qualified:validCount(approached)?'Maximum autorisé : '+approached:'Renseigne d’abord les passagers approchés.',
      accompanied:validCount(qualified)?'Maximum autorisé : '+Math.min(approachLimit,qualified):'Renseigne d’abord les échanges qualifiés.',
      leaflets:validCount(approached)?'Maximum autorisé : '+approached:'Renseigne d’abord les passagers approchés.'
    };
    const errors={};
    for(const [key,input] of Object.entries(counts)) {
      const value=summary[key],missing=value===''||value==null;
      if(input.validity?.badInput||(!missing&&!validCount(value))) {
        errors[key]='Saisis un nombre entier positif ou nul.';
      }else if(missing) {
        if(requireAll)errors[key]='Renseigne les quatre totaux '+(daily?'de la journée':'du shift')+', avec 0 si besoin.';
      }else if(key==='accompanied'&&qualifiedLimit<=approachLimit&&value>qualifiedLimit) {
        errors[key]='Les accompagnements dépassent le nombre d’échanges qualifiés ('+qualifiedLimit+' maximum).';
      }else if(key!=='approached'&&value>approachLimit) {
        const subjects={qualified:'Les échanges qualifiés',accompanied:'Les accompagnements',leaflets:'Les leaflets distribués'};
        errors[key]=subjects[key]+' dépassent le nombre de passagers approchés ('+approachLimit+' maximum).';
      }
      const message=errors[key]||'';
      input.setAttribute('aria-invalid',String(Boolean(message)));
      countErrors[key].textContent=message;countLimits[key].textContent=hints[key];
    }
    const validPassengers=[approached,qualified,accompanied].every(validCount)&&!errors.approached&&!errors.qualified&&!errors.accompanied;
    shares.hidden=!validPassengers;breakdownHint.hidden=validPassengers;
    if(validPassengers) {
      [approached-qualified,qualified-accompanied,accompanied].forEach((n,i)=>shareValues[i].textContent=approached?n+' · '+percent.format(n/approached):'0');
    }else breakdownHint.textContent=errors.approached||errors.qualified||errors.accompanied
      ?'Corrige les totaux des passagers pour afficher la répartition.'
      :'Renseigne les trois totaux de passagers pour afficher la répartition.';
    activityErrors=errors;return errors;
  }
  for(const [key,label] of [['approached','Passagers approchés'],['qualified','Dont échanges qualifiés'],['accompanied','Dont accompagnés'],['leaflets','Leaflets distribués']]) {
    const field=quantity(label,summary[key],n=>{summary[key]=n;refresh();change();});
    const group=el('div','report-count-field');
    const limit=el('small','report-count-limit'),note=el('small','report-count-error');
    limit.id='shift-'+session.id+'-'+key+'-limit';note.id='shift-'+session.id+'-'+key+'-error';
    note.setAttribute('aria-live','polite');
    field.input.setAttribute('aria-describedby',limit.id+' '+note.id);field.input.setAttribute('aria-required','true');
    counts[key]=field.input;countErrors[key]=note;countLimits[key]=limit;
    group.append(field.node,limit,note);metrics.append(group);
  }
  activity.append(metrics,breakdown);form.append(activity);

  function allocationFields(options,read,write,prefix,label) {
    const list=el('div','report-category-list'),editors=new Map();
    const headings=el('div','report-category-columns');headings.setAttribute('aria-hidden','true');
    headings.append(el('span','','Catégorie'),el('span','',label));list.append(headings);
    for(const option of options) {
      const field=quantity(option.label,read(option.value),n=>{write(option.value,n);refresh();change();});
      field.input.setAttribute('aria-label',option.label+' — '+label.toLocaleLowerCase('fr'));
      field.node.className+=' report-category-field';
      const row=el('div','report-category-row'),limit=el('small','report-allocation-limit'),note=el('small','report-count-error');
      limit.id='shift-'+session.id+'-'+prefix+'-'+option.value+'-limit';note.id='shift-'+session.id+'-'+prefix+'-'+option.value+'-error';
      note.setAttribute('aria-live','polite');field.input.setAttribute('aria-describedby',limit.id+' '+note.id);
      row.append(field.node,limit,note);list.append(row);editors.set(option.value,{input:field.input,limit,error:note});
    }
    return {list,editors};
  }
  function allocationCounter() {
    const node=el('div','report-allocation-balance'),total=el('strong'),detail=el('span');
    node.setAttribute('role','status');node.setAttribute('aria-live','polite');node.append(total,detail);
    return {node,total,detail};
  }
  const places=part('Destinations clients');
  const destinationCounter=allocationCounter();
  const destinationFields=allocationFields(destinationCategories,
    category=>summary.destinations.find(row=>row.category===category)?.accompanied,
    (category,value)=>{summary.destinations.find(row=>row.category===category).accompanied=value;},
    'destination','Clients accompagnés');
  places.append(line('Répartis tous les clients accompagnés entre les catégories de destination.'),destinationCounter.node,destinationFields.list);
  form.append(places);

  const needs=part('Demandes des passagers');
  const needCounter=allocationCounter();
  const needFields=allocationFields(config.needs||[],
    need=>summary.needs.find(row=>row.need===need)?.quantity,
    (need,quantity)=>{const row=summary.needs.find(item=>item.need===need);if(row)row.quantity=quantity;else summary.needs.push({need,quantity});},
    'need','Échanges qualifiés');
  if(config.needs?.length) {
    needs.append(line('Répartis les échanges qualifiés selon le besoin principal.'),needCounter.node,needFields.list);form.append(needs);
  }
  function updateAllocation(fields,counter,read,target,reference,unit,parentError) {
    const entries=[...fields.editors].map(([key,editor])=>({key,editor,value:numberOrZero(read(key))}));
    const invalid=entries.some(item=>!validCount(item.value)||item.editor.input.validity?.badInput);
    const targetValid=validCount(target)&&!parentError;
    const assigned=invalid?null:entries.reduce((total,item)=>total+item.value,0);
    for(const item of entries) {
      const invalidOthers=entries.some(other=>other!==item&&(!validCount(other.value)||other.editor.input.validity?.badInput));
      const others=entries.reduce((total,other)=>total+(other!==item&&validCount(other.value)?other.value:0),0);
      const maximum=targetValid?Math.max(0,target-(invalidOthers?0:others)):MAX;
      item.editor.input.max=String(maximum);
      item.editor.limit.textContent=targetValid?'Maximum autorisé : '+maximum:'Renseigne d’abord « '+reference+' ».';
      let message='';
      if(!validCount(item.value)||item.editor.input.validity?.badInput)message='Saisis un nombre entier positif ou nul.';
      else if(targetValid&&item.value>maximum)message='Maximum dépassé : '+maximum+' autorisé'+(maximum===1?'':'s')+' dans cette catégorie.';
      item.editor.error.textContent=message;item.editor.input.setAttribute('aria-invalid',String(Boolean(message)));
    }
    let state='pending',total='',detail='';
    if(parentError) {
      state='error';total='Totaux de la journée à corriger';detail='Vérifie « '+reference+' » dans '+activityTitle.toLocaleLowerCase('fr')+'.';
    }else if(!validCount(target)) {
      total='Répartition à compléter';detail='Renseigne d’abord « '+reference+' ».';
    }else if(invalid) {
      state='error';total='Quantités à corriger';detail='Utilise des nombres entiers positifs ou nuls.';
    }else {
      const left=target-assigned;total=assigned+' / '+target+' '+unit+' répartis';
      if(left<0){state='error';detail='Dépassement de '+(-left)+' — corrige la répartition ou le total.';}
      else if(left>0)detail='Reste '+left+' à répartir.';
      else{state='complete';detail=target===0?'Aucun '+(unit==='accompagnés'?'accompagnement':'échange')+' à répartir.':'Répartition complète.';}
    }
    counter.node.className='report-allocation-balance is-'+state;
    counter.total.textContent=total;counter.detail.textContent=detail;
  }
  function refresh() {
    updateActivity();
    updateAllocation(destinationFields,destinationCounter,category=>summary.destinations.find(row=>row.category===category)?.accompanied,
      summary.accompanied,'Dont accompagnés','accompagnés',activityErrors.approached||activityErrors.qualified||activityErrors.accompanied);
    if(needFields.editors.size)updateAllocation(needFields,needCounter,need=>summary.needs.find(row=>row.need===need)?.quantity,
      summary.qualified,'Dont échanges qualifiés','échanges',activityErrors.approached||activityErrors.qualified);
  }
  refresh();
  const qual=part(daily?'Observations de la journée':'Observations de fin de shift');
  const questions=feedbackFields(config,daily?null:session.terminal,data.answers,change,true);
  qual.append(questions.node);form.append(qual);
  const submitButton=el('button','btn btn-primary',correcting?'Enregistrer la correction':preview?'Terminer l’aperçu':'Envoyer le rapport');submitButton.type='submit';
  const status=el('small','report-save-state');
  const restore=button('Recharger le brouillon enregistré',async()=>{
    try{await reload();}catch(err){fail(err.message||'Chargement impossible.');}
  });
  const retry=button('Réessayer la sauvegarde',journal.retry);
  journal.watch(()=>{status.textContent=journal.message;restore.hidden=!journal.conflicted;retry.hidden=!journal.retryable;submitButton.disabled=journal.conflicted;});
  form.append(error,actions(submitButton,restore,retry,status));
  function fail(text,input){error.textContent=text;error.hidden=false;input?.focus();}
  let sending=false;
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(sending||journal.conflicted)return;
    refresh();
    const output={},errors=updateActivity(true);
    for(const [key,input] of Object.entries(counts)) {
      if(errors[key])return fail(errors[key],input);output[key]=summary[key];
    }
    output.destinations=[];
    for(const [category,{input}] of destinationFields.editors) {
      const accompanied=numberOrZero(summary.destinations.find(row=>row.category===category)?.accompanied);
      if(input.validity?.badInput||!validCount(accompanied))return fail('Vérifie les quantités de clients accompagnés par catégorie.',input);
      if(accompanied>Number(input.max))return fail('La répartition dépasse le nombre indiqué dans « Dont accompagnés ». Maximum autorisé ici : '+input.max+'.',input);
      if(accompanied)output.destinations.push({category,accompanied});
    }
    if(output.destinations.reduce((total,row)=>total+row.accompanied,0)!==output.accompanied)
      return fail('Répartis tous les clients accompagnés entre les catégories : '+destinationCounter.total.textContent+'. '+destinationCounter.detail.textContent,destinationFields.editors.values().next().value?.input);
    output.needs=[];
    for(const [need,{input}] of needFields.editors) {
      const quantity=numberOrZero(summary.needs.find(row=>row.need===need)?.quantity);
      if(input.validity?.badInput||!validCount(quantity))return fail('Vérifie les quantités par besoin.',input);
      if(quantity>Number(input.max))return fail('La répartition des demandes dépasse les échanges qualifiés. Maximum autorisé ici : '+input.max+'.',input);
      if(quantity)output.needs.push({need,quantity});
    }
    if(needFields.editors.size&&output.needs.reduce((total,row)=>total+row.quantity,0)!==output.qualified)
      return fail('La somme des demandes doit correspondre au nombre d’échanges qualifiés.',needFields.editors.values().next().value.input);
    const {values,error:answerError,control}=questions.read();
    if(answerError)return fail(answerError,control);
    sending=true;form.inert=true;submitButton.disabled=true;
    try {
      const rev=await journal.prepare();
      if(rev!==null)submit({draft_rev:rev,...(correcting?{correction_base_revision:journal.baseRevision}:{}),summary:output,answers:values});
    }finally{sending=false;form.inert=false;submitButton.disabled=journal.conflicted;}
  });
  card.append(form);return card;
}
