import {el, button} from './field-controls.js?v=20261130-report1';
import {searchableSelect,setSearchableOptions,syncSearchableSelect,closePhotoDropdown} from './photo-select-search.js?v=20261204-english-range1';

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
export function photoSectorOptions(catalog,promoterId,brandId) {
  if(!promoterId||!brandId)return [];
  const agencies=new Set(catalog.promoters.filter(row=>String(row.id)===String(promoterId)).map(row=>String(row.agency_id)));
  if(!agencies.size)return [];
  return String(brandId)==='787'?(catalog.imperial_sectors||[]).filter(row=>Number(row.division_id)===1):catalog.sectors.filter(row=>agencies.has(String(row.agency_id)));
}
export function photoStoreOptions(catalog,promoterId,brandId,sectorId) {
  const selected=photoSectorOptions(catalog,promoterId,brandId).find(row=>String(row.id)===String(sectorId));
  if(!selected)return [];
  const imperial=String(brandId)==='787';
  return (imperial?(catalog.imperial_stores||[]):catalog.stores).filter(row=>String(row.sector_id)===String(selected.id)&&String(row.agency_id)===String(selected.agency_id)&&(!imperial||row.outlet_id!=null));
}
export function validateFiles(files,count=0) {
  if(files.length+count>MAX_PHOTOS)throw Error('Choose a maximum of five photos per upload.');
  if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>MAX_BYTES))
    throw Error('Use JPEG, PNG or WebP photos up to 5 MB each. Convert HEIC files before adding them.');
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
export async function renderPhotos(root,{load,upload,userId,isCurrent=()=>true,onHome=()=>{}}) {
  if(draft?.userId!==userId)clearPhotoDraft();
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  draft ||= {userId,photos:[],date:today,agencyId:'',sectorId:'',storeId:'',promoterId:'',brandId:'',comments:'',retry:null,busy:false};
  const state=draft;
  const host=el('section','panel photo-module');
  const status=el('p','notice','Loading lists…');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  host.append(el('h1','','Add photos'),el('p','muted','Select your name and brand first, then the sector, store and photos.'),status);
  root.replaceChildren(host);
  let catalog;
  try {catalog=await load();}catch(error){status.textContent=error.status===404?'The photo module is awaiting activation on the server.':error.message;return;}
  if(!isCurrent())return;
  if(!['agencies','sectors','stores','promoters','brands'].every(key=>Array.isArray(catalog?.[key]))){status.textContent='The new lists are awaiting activation. Refresh the page shortly.';return;}
  if(!catalog.promoters.length||!catalog.brands.length){status.textContent='No promoter or brand available. Contact your site manager.';return;}
  const form=el('form'),fields=el('fieldset','photo-fields');
  const date=el('input'),sector=el('select'),store=el('select'),promoter=el('select'),brand=el('select'),comments=el('textarea'),list=el('div','photo-list');
  date.type='date';for(const input of [date,sector,store,promoter,brand])input.required=true;
  comments.maxLength=2000;comments.rows=3;comments.placeholder='Additional information (optional)';
  function field(text,input){const label=el('div','field');input.setAttribute('aria-label',text);const title=el('label','',text);input.id ||= 'photo-field-'+crypto.randomUUID();const control=input.tagName==='SELECT'?searchableSelect(input,text):input;title.htmlFor=input.tagName==='SELECT'?input.id+'-trigger':input.id;label.append(title,control);return label;}
  function option(select,value,text){const o=el('option','',text);o.value=value;select.append(o);}
  function choices(select,rows,placeholder,kind){setSearchableOptions(select,catalogueOptions(rows,kind),placeholder,!rows.length);}
  choices(promoter,catalog.promoters,'Select a promoter','promoter');
  choices(brand,catalog.brands,'Select a brand');
  const scopeHint=el('p','muted');scopeHint.setAttribute('role','status');
  function updateScope(){
    const sectors=photoSectorOptions(catalog,promoter.value,brand.value);
    choices(sector,sectors,'Select a sector');
    const selectedSector=sectors.find(row=>String(row.id)===sector.value);
    choices(store,photoStoreOptions(catalog,promoter.value,brand.value,sector.value),'Select a store');
    state.agencyId=selectedSector?String(selectedSector.agency_id):'';state.sectorId=sector.value;state.storeId=store.value;state.promoterId=promoter.value;state.brandId=brand.value;
    scopeHint.textContent=!promoter.value||!brand.value?'Select your name and brand to display sectors.':!sectors.length?'No eligible sectors available. Contact your site manager.':brand.value==='787'?'Division A · Shops with an Outlet ID only.':!sector.value?'Select a sector to display stores.':'';
  }
  const files=el('input');files.type='file';files.accept='image/jpeg,image/png,image/webp';files.multiple=true;
  function lock(){fields.disabled=state.busy||!!state.retry;for(const select of host.querySelectorAll('select'))syncSearchableSelect(select);if(fields.disabled)closePhotoDropdown();send.disabled=state.busy||!state.photos.length;send.textContent=state.busy?'Uploading…':state.retry?'Retry the same upload':'Save photos';discard.disabled=state.busy;}
  function paintPhotos(){
    list.replaceChildren();
    for(const p of state.photos){
      const card=el('div','photo-card'),image=el('img');image.src=p.preview;image.alt='Preview of the selected photo';
      if(!p.label){p.label=el('select');for(const label of PHOTO_LABELS)option(p.label,label,label==='Competiton'?'Competition':label);}
      p.label.required=true;
      const remove=button('Remove photo',()=>{URL.revokeObjectURL(p.preview);state.photos=state.photos.filter(x=>x!==p);paintPhotos();});
      card.append(image,field('Caption',p.label),remove);list.append(card);
    }
    lock();
  }
  function resetSelection(){for(const p of state.photos)URL.revokeObjectURL(p.preview);state.photos=[];paintPhotos();}
  date.onchange=()=>{state.date=date.value;};
  sector.onchange=()=>{store.value='';updateScope();};
  store.onchange=()=>{updateScope();};
  promoter.onchange=brand.onchange=()=>{sector.value='';store.value='';updateScope();};
  comments.oninput=()=>{state.comments=comments.value;};
  function selectPhotos(input){
    try {
      const selected=[...input.files];validateFiles(selected,state.photos.length);
      for(const file of selected)state.photos.push({id:crypto.randomUUID(),file,preview:URL.createObjectURL(file)});
      state.message=status.textContent='Photos remain in this tab until they are saved.';paintPhotos();
    }catch(error){status.textContent=error.message;}
    input.value='';
  }
  files.onchange=()=>selectPhotos(files);
  fields.append(field('Promoter',promoter),field('Brand',brand),scopeHint,field('Sector',sector),field('Store',store),field('Date',date),field('Choose photos',files),el('p','muted','Maximum 5 photos · 5 MB each · JPEG, PNG or WebP'),list,field('Comments',comments));
  const send=el('button','btn primary','Save photos');send.type='submit';
  const discard=button('Clear selection',()=>{
    if(state.retry&&!window.confirm('An upload may be pending. Clearing the selection does not delete photos already received. Continue?'))return;
    state.retry=null;resetSelection();state.message=status.textContent='Selection cleared.';
  });
  form.append(fields,send,discard);host.append(form);
  const saved={sector:state.sectorId,store:state.storeId,promoter:state.promoterId,brand:state.brandId};
  date.value=state.date;promoter.value=saved.promoter;brand.value=saved.brand;comments.value=state.comments;
  updateScope();sector.value=saved.sector;updateScope();store.value=saved.store;updateScope();
  state.refresh=()=>{if(isCurrent()){paintPhotos();status.textContent=state.message||(state.busy?'Uploading…':state.retry?'Upload not confirmed: retry the same upload.':'Complete the details, then add your photos.');}};
  state.refresh();
  function showRecap(recap){
    if(!isCurrent())return;
    form.hidden=true;
    status.textContent='Photos saved. They are available in galleries and reporting.';
    const panel=el('section','photo-recap'),heading=el('h2','','Photos saved'),details=el('dl','photo-recap-details');
    heading.tabIndex=-1;
    for(const [label,value] of recap.details)details.append(el('dt','',label),el('dd','',value));
    const captions=el('ul','photo-recap-cards'),urls=[];
    for(const {file,label} of recap.photos){
      const card=el('li'),link=el('a'),img=el('img');
      const url=URL.createObjectURL(file);urls.push(url);
      link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.title=file.name;
      img.src=url;img.alt=label+' · '+file.name;
      link.append(img,el('span','',label));card.append(link);captions.append(card);
    }
    const countdown=el('p','muted');
    const deadline=Date.now()+8000;
    let timer,finished=false;
    function stop(){finished=true;clearTimeout(timer);for(const url of urls)URL.revokeObjectURL(url);}
    const more=button('Yes, add more photos',()=>{
      if(finished||!isCurrent())return;
      stop();panel.remove();form.hidden=false;
      state.message=status.textContent='Filters kept. Choose your next photos.';
      files.focus();
    });
    const home=button('Back to home',()=>{if(finished||!isCurrent())return;stop();onHome();});
    function tick(){
      if(finished)return;
      if(!isCurrent()){stop();return;}
      const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      countdown.textContent='Returning to home in '+seconds+' second'+(seconds===1?'':'s')+'…';
      if(!seconds){stop();onHome();return;}
      timer=setTimeout(tick,250);
    }
    panel.append(heading,details,captions,el('p','','Would you like to add more photos?'),more,home,countdown);
    host.append(panel);heading.focus();tick();
  }
  form.onsubmit=async event=>{
    event.preventDefault();if(state.busy||!state.photos.length)return;
    if(!state.retry&&(!form.reportValidity()||(!state.agencyId||![sector,store,promoter,brand].every(input=>input.value)))){status.textContent='Select the promoter, brand, sector and store.';return;}
    let recap;
    state.busy=true;lock();state.message=status.textContent='Preparing and uploading photos…';
    try {
      if(!state.retry)state.retry={request_id:crypto.randomUUID(),details:{date:date.value,agency_id:Number(state.agencyId),sector_id:Number(sector.value),store_id:Number(store.value),promoter_id:Number(promoter.value),brand_id:Number(brand.value),comments:comments.value.trim()},photos:await photoManifest(state.photos,brand.value)};
      const data=new FormData();data.set('submission',JSON.stringify(state.retry));for(const p of state.photos)data.set(p.id,p.file,p.file.name);
      const result=await upload(data);
      if(!Array.isArray(result?.pictures)||result.pictures.length!==state.photos.length)throw Error('Incomplete confirmation. Retry the same upload.');
      const selectedText=select=>select.selectedOptions[0]?.textContent||select.value;
      recap={details:[['Photos',String(state.photos.length)],['Promoter',selectedText(promoter)],['Brand',selectedText(brand)],['Sector',selectedText(sector)],['Store',selectedText(store)],['Date',date.value]],photos:state.photos.map(p=>({file:p.file,label:p.label.selectedOptions[0]?.textContent||p.label.value}))};
      if(comments.value.trim())recap.details.push(['Comments',comments.value.trim()]);
      state.retry=null;resetSelection();state.comments='';comments.value='';files.value='';state.message='Photos saved. They are available in galleries and reporting.';
    }catch(error){state.message=error.message||'Upload interrupted. Keep this tab open and retry.';}
    finally{state.busy=false;state.refresh?.();if(recap)showRecap(recap);}
  };
}
