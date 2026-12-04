import {el, button} from './field-controls.js?v=20261130-report1';

const dateFormat=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const formatNumber=new Intl.NumberFormat('fr-FR');
const destinationCategories=[['duty_free','Duty Free'],['fashion','Mode'],['relay','Relay'],['food_beverage','Restauration'],['lounge','Lounges'],['other','Autre']];
function showTable(headers,rows) {
  const wrap=el('div','receipt-table-wrap'),table=el('table','receipt-table');
  const head=table.createTHead().insertRow();
  for(const title of headers) {const th=el('th','',title);th.scope='col';head.append(th);}
  const body=table.createTBody();
  for(const row of rows) {
    const tr=body.insertRow();
    for(const value of row) tr.insertCell().textContent=typeof value==='number'?formatNumber.format(value):value;
  }
  wrap.append(table);return wrap;
}
function showReceipt(data) {
  const body=el('div','receipt-body');
  const entries=data.entries||[];
  const extime=data.kind==='extime';
  const findLabel=(items,key)=>items?.find(o=>o.value===key)?.label||String(key);
  const names=new Map(), needs=new Map();
  const categories=new Map(destinationCategories.map(([key])=>[key,0]));
  function tallyCategory(where,visited,explicitCategory) {
    const key=explicitCategory || (typeof where==='object'?where?.category:data.destinations?.find(d=>d.value===where)?.category);
    const category=categories.has(key)?key:'other';
    categories.set(category,categories.get(category)+(Number(visited)||0));
  }
  function tallyShop(where,rec,visited) {
    if(!where)return;
    const name=typeof where==='object'?where.label:findLabel(data.destinations,where);
    const tally=names.get(name)||[0,0];
    tally[0]+=Number(rec)||0;tally[1]+=Number(visited)||0;names.set(name,tally);
  }
  function tallyNeed(need,n) {if(need)needs.set(need,(needs.get(need)||0)+n);}
  const totals={approached:0,qualified:0,accompanied:0,leaflets:0};
  for(const {metric,data:p} of entries) {
    if(metric==='shift_summary') {
      for(const key of Object.keys(totals))totals[key]+=p[key]||0;
      for(const row of p.destinations||[]) {
        if(extime)tallyCategory(row.destination,row.accompanied,row.category);
        else tallyShop(row.destination,row.recommended,row.accompanied);
      }
      for(const row of p.needs||[])tallyNeed(row.need,row.quantity);
    } else if(metric==='contact') {
      totals.approached++;
      if(['qualified','accompanied'].includes(p.outcome))totals.qualified++;
      if(p.outcome==='accompanied'){totals.accompanied++;if(extime)tallyCategory(p.store,1);else tallyShop(p.store,0,1);}
      if(!extime)for(const dest of p.destinations||[])tallyShop(dest,1,0);
      tallyNeed(p.need,1);
    } else if(metric==='leaflets')totals.leaflets+=p.quantity;
  }
  if(data.mode==='shift') {
    body.append(showTable(['Passagers approchés','Échanges qualifiés',extime?'Dont accompagnés':'Accompagnés','Leaflets'],[Object.values(totals)]));
    if(extime) {
      body.append(el('h3','','Destinations clients'),showTable(['Catégorie','Clients accompagnés'],destinationCategories.map(([key,label])=>[label,categories.get(key)])));
    }
    if(needs.size) {
      if(extime)body.append(el('h3','','Demandes des passagers'));
      body.append(showTable(['Demande principale','Passagers'],Array.from(needs,([key,n])=>[findLabel(data.needs,key),n])));
    }
    if(!extime&&names.size)body.append(showTable(['Boutique ou lieu','Recommandations','Accompagnements'],Array.from(names,([name,counts])=>[name,...counts])));
  }
  const feedback=entries.find(e=>e.metric==='feedback')?.data||{};
  const answers=el('dl','receipt-answers');
  for(const field of data.fields||[]) {
    const answer=feedback[field.key];if(answer===undefined||answer===null||answer==='')continue;
    const label=v=>field.type==='boolean'?(v===true||v==='true'?'Oui':'Non'):
      findLabel(field.type==='store'&&!field.options?.length?data.destinations:field.options,v);
    const value=Array.isArray(answer)?answer.map(label).join(', '):label(answer);
    const part=el('div');part.append(el('dt','',field.label),el('dd','',value));answers.append(part);
  }
  if(answers.childElementCount)body.append(answers);
  if(!body.childElementCount)body.append(el('p','muted','Aucune réponse renseignée.'));
  return body;
}
export function appendReceipts(root,reportId,manage,isCurrent) {
  const section=el('section','admin-panel receipt-section');
  section.append(el('h2','','Rapports reçus'),el('p','muted','Détail de chaque envoi, réservé au manager.'));
  const list=el('div','receipt-list'),status=el('p','muted');
  status.setAttribute('role','status');
  let cursor={},hasMore=true,loading=false,loaded=0,generation=0,range={from:'',to:''};
  const filters=el('form','receipt-date-filter'),from=el('input'),to=el('input');
  from.type=to.type='date';
  function dateField(label,input){const field=el('label','field',label);field.append(input);return field;}
  const apply=el('button','btn primary','Filtrer');apply.type='submit';
  const clear=button('Réinitialiser',()=>{from.value=to.value='';from.max=to.min='';reset();},'ghost');
  function reset(){
    if(from.value&&to.value&&from.value>to.value){status.textContent='La date de début doit précéder la date de fin.';return;}
    generation++;range={from:from.value,to:to.value};cursor={};hasMore=true;loading=false;loaded=0;list.replaceChildren();void load();
  }
  from.addEventListener('change',()=>{to.min=from.value;});
  to.addEventListener('change',()=>{from.max=to.value;});
  filters.addEventListener('submit',event=>{event.preventDefault();reset();});
  filters.append(dateField('Date de début',from),dateField('Date de fin',to),apply,clear);
  const next=button('Voir les envois suivants',()=>load());
  section.append(filters,el('p','muted','Filtre les envois par date du rapport, bornes incluses. Les KPI ci-dessus couvrent toute la période.'),list,status,next);root.append(section);
  function addItem(meta) {
    const item=el('details','receipt-item'),title=el('summary'),detail=el('div');
    const day=meta.day?dateFormat.format(new Date(meta.day+'T12:00:00Z')):'Date inconnue';
    title.textContent=[day,meta.place,meta.promoter].filter(Boolean).join(' · ');
    item.append(title,detail);list.append(item);
    let pending=false,done=false;
    async function open() {
      if(pending||done||!isCurrent())return;
      pending=true;detail.replaceChildren(el('p','muted','Chargement du rapport…'));
      try {
        const data=await manage('submission',reportId,{session_id:meta.id});
        if(!isCurrent())return;
        detail.replaceChildren(data?showReceipt(data):el('p','muted','Cet envoi est indisponible.'));done=true;
        if(data) {
          const message=el('p','notice');message.hidden=true;message.setAttribute('role','status');
          const remove=button('Supprimer le rapport et recommencer',async()=>{
            if(remove.disabled||!isCurrent())return;
            if(!window.confirm('Supprimer le rapport du '+day+' — '+(meta.promoter||'Ambassadeur non renseigné')+' ?\n\nSes réponses et KPI seront retirés. La journée pourra être remplie à nouveau. Cette suppression est définitive.'))return;
            remove.disabled=true;message.hidden=false;message.textContent='Suppression en cours…';
            try {
              const result=await manage('delete_submission',reportId,{session_id:meta.id,report_revision:meta.report_revision,confirm_delete:true});
              if(result?.deleted!==true)throw Error('La suppression n’a pas été confirmée.');
              if(isCurrent())location.reload();
            } catch(error) {
              if(isCurrent()){message.className='notice error';message.textContent=error.message||'Impossible de supprimer le rapport.';remove.disabled=false;}
            }
          },'danger');
          detail.append(remove,message);
        }
      } catch {if(isCurrent())detail.replaceChildren(el('p','notice error','Impossible de charger cet envoi.'),button('Réessayer',open));}
      finally {pending=false;}
    }
    item.addEventListener('toggle',()=>{if(item.open)void open();});
  }
  async function load() {
    if(loading||!hasMore||!isCurrent())return;
    const requestGeneration=generation,activeRange=range;
    const current=()=>isCurrent()&&requestGeneration===generation;
    const filtered=!!(activeRange.from||activeRange.to);
    loading=true;next.hidden=true;status.textContent='Chargement des envois…';
    try {
      let matches=0;
      do {
        const rows=await manage('submissions',reportId,cursor);
        if(!current())return;
        if(!Array.isArray(rows))throw Error('Invalid submissions');
        const page=rows.slice(0,25);
        const selected=filtered?page.filter(row=>row.day&&(!activeRange.from||row.day>=activeRange.from)&&(!activeRange.to||row.day<=activeRange.to)):page;
        selected.forEach(addItem);loaded+=selected.length;matches+=selected.length;
        hasMore=rows.length>25;
        if(hasMore) {const last=page[page.length-1];const nextCursor={before_end:last.ended_at,before_id:last.id};if(!last.ended_at||!last.id||(cursor.before_end===nextCursor.before_end&&cursor.before_id===nextCursor.before_id))throw Error('Invalid pagination cursor');cursor=nextCursor;}
      }while(filtered&&hasMore&&matches<25&&current());
      if(!current())return;
      status.textContent=filtered?(loaded?loaded+' rapport(s) affiché(s)'+(hasMore?' · D’autres envois peuvent correspondre.':''):'Aucun rapport pour cette période.'):(loaded?'':'Aucun rapport envoyé pour le moment.');
      next.textContent='Voir les envois suivants';
    } catch {
      if(!current())return;
      status.textContent='Impossible de charger les envois.';next.textContent='Réessayer';
    } finally {if(current()){loading=false;next.hidden=!hasMore;}}
  }
  void load();
}
