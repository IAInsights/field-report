import {el, button} from './field-controls.js?v=20261130-report1';
import {searchableSelect,setSearchableOptions,syncSearchableSelect,closePhotoDropdown} from './photo-select-search.js?v=20261204-photo-popup6';

export const MAX_PHOTOS=5, MAX_BYTES=5*1024*1024;
export const PHOTO_LABELS=['Stand','Promoter','Competiton','Backwall','Gondola','Other'];
export function displayName(value,kind='catalog') {
  const name=String(value||'').normalize('NFC').trim().replace(/\s+/g,' ');
  return name.replace(/[\p{L}\p{M}\d]+/gu,word=>{
    if(kind!=='promoter'&&(/\d/.test(word)||/^[A-Z]{1,3}$/.test(word)))return word;
    if(kind!=='promoter'&&word!==word.toUpperCase()&&word!==word.toLowerCase())return word;
    return word[0].toLocaleUpperCase('fr')+word.slice(1).toLocaleLowerCase('fr');
  });
}
export function catalogueOptions(rows,kind='catalog') {
  const distinct=[...new Map(rows.map(row=>[String(row.id),{...row,label:displayName(row.label,kind)}])).values()];
  const names=new Map();for(const row of distinct){const key=row.label.toLocaleLowerCase('fr');names.set(key,(names.get(key)||0)+1);}
  return distinct.map(row=>({...row,label:row.label+(names.get(row.label.toLocaleLowerCase('fr'))>1?' · #'+row.id:'')}))
    .sort((a,b)=>a.label.localeCompare(b.label,'fr',{sensitivity:'base',numeric:true})||String(a.id).localeCompare(String(b.id)));
}
export function validateFiles(files,count=0) {
  if(files.length+count>MAX_PHOTOS)throw Error('Choisis au maximum cinq photos par envoi.');
  if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>MAX_BYTES))
    throw Error('Utilise des photos JPEG, PNG ou WebP de 5 Mo maximum chacune. Convertis les fichiers HEIC avant de les ajouter.');
}
export async function photoManifest(photos,brandId) {
  return Promise.all(photos.map(async p=>({id:p.id,brand_id:Number(brandId),name:p.file.name.slice(0,200),
    mime:p.file.type,size:p.file.size,label:p.label.value.trim(),
    sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await p.file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')})));
}

// Kept in memory across navigation: an ambiguous upload must retain its files and request ID.
let draft=null;
export const photoBusy=()=>!!draft?.busy;
export const hasPhotoDraft=()=>!!draft?.photos.length;
export function clearPhotoDraft() {
  for(const p of draft?.photos||[])URL.revokeObjectURL(p.preview);
  draft=null;
}
export async function renderPhotos(root,{load,upload,userId,isCurrent=()=>true}) {
  if(draft?.userId!==userId)clearPhotoDraft();
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  draft ||= {userId,photos:[],date:today,agencyId:'',sectorId:'',storeId:'',promoterId:'',brandId:'',comments:'',retry:null,busy:false};
  const state=draft;
  const host=el('section','panel photo-module');
  const status=el('p','notice','Chargement des listes…');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  host.append(el('h1','','Ajouter des photos'),el('p','muted','Choisis l’agence, le secteur, la boutique et le promoteur, puis la marque et les photos.'),status);
  root.replaceChildren(host);
  let catalog;
  try {catalog=await load();}catch(error){status.textContent=error.status===404?'Le module photo attend son activation sur le serveur.':error.message;return;}
  if(!isCurrent())return;
  if(!['agencies','sectors','stores','promoters','brands'].every(key=>Array.isArray(catalog?.[key]))){status.textContent='Les nouvelles listes attendent leur activation. Actualise la page dans quelques instants.';return;}
  if(!catalog.agencies.length||!catalog.brands.length){status.textContent='Aucune agence ou marque disponible. Contacte le responsable du site.';return;}
  const form=el('form'),fields=el('fieldset','photo-fields');
  const date=el('input'),agency=el('select'),sector=el('select'),store=el('select'),promoter=el('select'),brand=el('select'),comments=el('textarea'),list=el('div','photo-list');
  date.type='date';for(const input of [date,agency,sector,store,promoter,brand])input.required=true;
  comments.maxLength=2000;comments.rows=3;comments.placeholder='Informations complémentaires (facultatif)';
  function field(text,input){const label=el('div','field');input.setAttribute('aria-label',text);const title=el('label','',text);input.id ||= 'photo-field-'+crypto.randomUUID();const control=input.tagName==='SELECT'?searchableSelect(input,text):input;title.htmlFor=input.tagName==='SELECT'?input.id+'-trigger':input.id;label.append(title,control);return label;}
  function option(select,value,text){const o=el('option','',text);o.value=value;select.append(o);}
  function choices(select,rows,placeholder,kind){setSearchableOptions(select,catalogueOptions(rows,kind),placeholder,!rows.length);}
  choices(agency,catalog.agencies,'Choisir une agence');
  choices(brand,catalog.brands,'Choisir une marque');
  const scopeHint=el('p','muted');scopeHint.setAttribute('role','status');
  function updateScope(){
    choices(sector,catalog.sectors.filter(row=>String(row.agency_id)===agency.value),'Choisir un secteur');
    choices(store,catalog.stores.filter(row=>String(row.agency_id)===agency.value&&String(row.sector_id)===sector.value),'Choisir une boutique');
    const people=catalog.promoters.filter(row=>String(row.agency_id)===agency.value);
    choices(promoter,people,'Choisir un promoteur','promoter');
    state.agencyId=agency.value;state.sectorId=sector.value;state.storeId=store.value;state.promoterId=promoter.value;
    scopeHint.textContent=!agency.value?'Choisis une agence pour afficher les secteurs et promoteurs.':!people.length?'Aucun promoteur actif pour cette agence. Contacte le responsable du site.':!sector.value?'Choisis un secteur pour afficher les boutiques.':'Tous les promoteurs actifs de l’agence sont disponibles.';
  }
  const files=el('input');files.type='file';files.accept='image/jpeg,image/png,image/webp';files.multiple=true;
  function lock(){fields.disabled=state.busy||!!state.retry;for(const select of host.querySelectorAll('select'))syncSearchableSelect(select);if(fields.disabled)closePhotoDropdown();send.disabled=state.busy||!state.photos.length;send.textContent=state.busy?'Envoi en cours…':state.retry?'Réessayer le même envoi':'Enregistrer les photos';discard.disabled=state.busy;}
  function paintPhotos(){
    list.replaceChildren();
    for(const p of state.photos){
      const card=el('div','photo-card'),image=el('img');image.src=p.preview;image.alt='Aperçu de la photo sélectionnée';
      if(!p.label){p.label=el('select');for(const label of PHOTO_LABELS)option(p.label,label,label);}
      p.label.required=true;
      const remove=button('Retirer la photo',()=>{URL.revokeObjectURL(p.preview);state.photos=state.photos.filter(x=>x!==p);paintPhotos();});
      card.append(image,field('Légende',p.label),remove);list.append(card);
    }
    lock();
  }
  function resetSelection(){for(const p of state.photos)URL.revokeObjectURL(p.preview);state.photos=[];paintPhotos();}
  date.onchange=()=>{state.date=date.value;};
  agency.onchange=()=>{sector.value='';store.value='';promoter.value='';updateScope();};
  sector.onchange=()=>{store.value='';updateScope();};
  store.onchange=()=>{updateScope();};
  promoter.onchange=()=>{state.promoterId=promoter.value;};
  brand.onchange=()=>{state.brandId=brand.value;};
  comments.oninput=()=>{state.comments=comments.value;};
  function selectPhotos(input){
    try {
      const selected=[...input.files];validateFiles(selected,state.photos.length);
      for(const file of selected)state.photos.push({id:crypto.randomUUID(),file,preview:URL.createObjectURL(file)});
      state.message=status.textContent='Les photos restent dans cet onglet jusqu’à leur enregistrement.';paintPhotos();
    }catch(error){status.textContent=error.message;}
    input.value='';
  }
  files.onchange=()=>selectPhotos(files);
  fields.append(field('Date',date),field('Agence',agency),field('Secteur',sector),field('Boutique',store),field('Promoteur',promoter),scopeHint,field('Marque',brand),field('Choisir des photos',files),el('p','muted','5 photos maximum · 5 Mo chacune · JPEG, PNG ou WebP'),list,field('Commentaires',comments));
  const send=el('button','btn primary','Enregistrer les photos');send.type='submit';
  const discard=button('Effacer la sélection',()=>{
    if(state.retry&&!window.confirm('Un envoi peut être en attente. Effacer la sélection ne supprime pas les photos déjà reçues. Continuer ?'))return;
    state.retry=null;resetSelection();state.message=status.textContent='Sélection effacée.';
  });
  form.append(fields,send,discard);host.append(form);
  date.value=state.date;agency.value=state.agencyId;sector.value=state.sectorId;store.value=state.storeId;promoter.value=state.promoterId;brand.value=state.brandId;comments.value=state.comments;
  // Populate dependent options before restoring their saved values.
  const saved={sector:state.sectorId,store:state.storeId,promoter:state.promoterId};
  updateScope();sector.value=saved.sector;updateScope();store.value=saved.store;updateScope();promoter.value=saved.promoter;state.promoterId=promoter.value;
  state.refresh=()=>{if(isCurrent()){paintPhotos();status.textContent=state.message||(state.busy?'Envoi en cours…':state.retry?'Envoi à confirmer : réessaie le même envoi.':'Renseigne les informations, puis ajoute tes photos.');}};
  state.refresh();
  form.onsubmit=async event=>{
    event.preventDefault();if(state.busy||!state.photos.length)return;
    if(!state.retry&&(!form.reportValidity()||![agency,sector,store,promoter,brand].every(input=>input.value))){status.textContent='Choisis l’agence, le secteur, la boutique, le promoteur et la marque.';return;}
    state.busy=true;lock();state.message=status.textContent='Préparation et envoi des photos…';
    try {
      if(!state.retry)state.retry={request_id:crypto.randomUUID(),details:{date:date.value,agency_id:Number(agency.value),sector_id:Number(sector.value),store_id:Number(store.value),promoter_id:Number(promoter.value),brand_id:Number(brand.value),comments:comments.value.trim()},photos:await photoManifest(state.photos,brand.value)};
      const data=new FormData();data.set('submission',JSON.stringify(state.retry));for(const p of state.photos)data.set(p.id,p.file,p.file.name);
      const result=await upload(data);
      if(!Array.isArray(result?.pictures)||result.pictures.length!==state.photos.length)throw Error('Confirmation incomplète. Réessaie le même envoi.');
      state.retry=null;resetSelection();state.message='Photos enregistrées. Elles sont disponibles dans les galeries et le reporting.';
    }catch(error){state.message=error.message||'Envoi interrompu. Garde cet onglet ouvert et réessaie.';}
    finally{state.busy=false;state.refresh?.();}
  };
}
