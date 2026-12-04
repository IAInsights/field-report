import {el, button} from './field-controls.js?v=20261130-report1';

export const MAX_PHOTOS=5, MAX_BYTES=5*1024*1024;
export function validateFiles(files,count=0) {
  if(files.length+count>MAX_PHOTOS)throw Error('Choisis au maximum cinq photos par envoi.');
  if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>MAX_BYTES))
    throw Error('Utilise des photos JPEG, PNG ou WebP de 5 Mo maximum chacune. Convertis les fichiers HEIC avant de les ajouter.');
}
export async function photoManifest(photos) {
  return Promise.all(photos.map(async p=>({id:p.id,brand_id:Number(p.brand.value),name:p.file.name.slice(0,200),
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
  draft ||= {userId,photos:[],sessionId:'',storeId:'',retry:null,busy:false};
  const state=draft;
  const host=el('section','panel photo-module');
  const status=el('p','notice','Chargement des rapports accessibles…');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  host.append(el('h1','','Ajouter des photos'),el('p','muted','Associe tes photos à un rapport déjà ouvert ou envoyé. Les photos sont enregistrées séparément des réponses.'),status);
  root.replaceChildren(host);
  let sessions;
  try {sessions=await load();}catch(error){status.textContent=error.status===404?'Le module photo attend son activation sur le serveur.':error.message;return;}
  if(!isCurrent())return;
  if(!Array.isArray(sessions)||!sessions.length){status.textContent='Aucun rapport avec boutique et marque GI accessibles. Ouvre d’abord ton rapport terrain.';return;}
  const form=el('form'),fields=el('fieldset','photo-fields');
  const report=el('select'),store=el('select'),list=el('div','photo-list');
  report.required=true;store.required=true;
  function field(text,input){const label=el('label','field');label.append(el('span','',text),input);return label;}
  function option(select,value,text){const o=el('option','',text);o.value=value;select.append(o);}
  option(report,'','Choisir un rapport');
  for(const s of sessions)option(report,s.id,[s.title,s.date,s.promoter_name,s.terminal_label].filter(Boolean).join(' · '));
  const chosen=()=>sessions.find(s=>s.id===report.value);
  const place=()=>chosen()?.stores.find(s=>String(s.id)===store.value);
  function showStores(){store.replaceChildren();option(store,'','Choisir une boutique');for(const p of chosen()?.stores||[])option(store,p.id,p.label);if(chosen()?.stores.length===1)store.value=String(chosen().stores[0].id);}
  const files=el('input');files.type='file';files.accept='image/jpeg,image/png,image/webp';files.multiple=true;
  const camera=el('input');camera.type='file';camera.accept='image/jpeg,image/png,image/webp';camera.setAttribute('capture','environment');
  function lock(){fields.disabled=state.busy||!!state.retry;send.disabled=state.busy||!state.photos.length;send.textContent=state.busy?'Envoi en cours…':state.retry?'Réessayer le même envoi':'Enregistrer les photos';discard.disabled=state.busy;}
  function paintPhotos(){
    list.replaceChildren();
    for(const p of state.photos){
      const card=el('div','photo-card'),image=el('img');image.src=p.preview;image.alt='Aperçu de la photo sélectionnée';
      p.label ||= el('input');p.label.type='text';p.label.required=true;p.label.maxLength=200;if(!p.label.value)p.label.value=p.file.name.slice(0,200);
      p.brand ||= el('select');p.brand.required=true;
      if(!p.brand.options.length){for(const b of place()?.brands||[])option(p.brand,b.id,b.label);}
      const remove=button('Retirer la photo',()=>{URL.revokeObjectURL(p.preview);state.photos=state.photos.filter(x=>x!==p);paintPhotos();});
      card.append(image,field('Légende',p.label),field('Marque',p.brand),remove);list.append(card);
    }
    lock();
  }
  function resetSelection(){for(const p of state.photos)URL.revokeObjectURL(p.preview);state.photos=[];paintPhotos();}
  report.onchange=()=>{resetSelection();showStores();state.sessionId=report.value;state.storeId=store.value;};
  store.onchange=()=>{resetSelection();state.storeId=store.value;};
  function selectPhotos(input){
    try {
      if(!place())throw Error('Choisis le rapport et la boutique avant les photos.');
      const selected=[...input.files];validateFiles(selected,state.photos.length);
      for(const file of selected)state.photos.push({id:crypto.randomUUID(),file,preview:URL.createObjectURL(file)});
      state.message=status.textContent='Les photos restent dans cet onglet jusqu’à leur enregistrement.';paintPhotos();
    }catch(error){status.textContent=error.message;}
    input.value='';
  }
  files.onchange=()=>selectPhotos(files);camera.onchange=()=>selectPhotos(camera);
  fields.append(field('Rapport et journée',report),field('Boutique',store),field('Choisir des photos',files),field('Prendre une photo',camera),el('p','muted','5 photos maximum · 5 Mo chacune · JPEG, PNG ou WebP'),list);
  const send=el('button','btn primary','Enregistrer les photos');send.type='submit';
  const discard=button('Effacer la sélection',()=>{
    if(state.retry&&!window.confirm('Un envoi peut être en attente. Effacer la sélection ne supprime pas les photos déjà reçues. Continuer ?'))return;
    state.retry=null;resetSelection();state.message=status.textContent='Sélection effacée.';
  });
  form.append(fields,send,discard);host.append(form);
  report.value=state.sessionId;showStores();store.value=state.storeId;
  // Do not attach a pending upload to a different report if permissions changed.
  if(!state.retry&&!place())resetSelection();
  state.refresh=()=>{if(isCurrent()){paintPhotos();status.textContent=state.message||(state.busy?'Envoi en cours…':state.retry?'Envoi à confirmer : réessaie le même envoi.':'Choisis ton rapport, puis les photos à ajouter.');}};
  state.refresh();
  form.onsubmit=async event=>{
    event.preventDefault();if(state.busy||!state.photos.length)return;
    if(!state.retry&&!form.reportValidity())return;
    state.busy=true;lock();state.message=status.textContent='Préparation et envoi des photos…';
    try {
      if(!state.retry)state.retry={request_id:crypto.randomUUID(),visit:{session_id:report.value,store_id:Number(store.value)},photos:await photoManifest(state.photos)};
      const data=new FormData();data.set('submission',JSON.stringify(state.retry));for(const p of state.photos)data.set(p.id,p.file,p.file.name);
      const result=await upload(data);
      if(!Array.isArray(result?.pictures)||result.pictures.length!==state.photos.length)throw Error('Confirmation incomplète. Réessaie le même envoi.');
      state.retry=null;resetSelection();state.message='Photos enregistrées. Elles sont disponibles dans les galeries et le reporting.';
    }catch(error){state.message=error.message||'Envoi interrompu. Garde cet onglet ouvert et réessaie.';}
    finally{state.busy=false;state.refresh?.();}
  };
}
