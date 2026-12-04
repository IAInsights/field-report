// One closed control per field. Its popup contains the search and choice list;
// the hidden select retains the original IDs used by the photo submission code.
const controls=new WeakMap();
let active=null,listening=false;
export const searchText=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').trim();
export function closePhotoDropdown(){active?.close(false);}
export function syncSearchableSelect(select){controls.get(select)?.sync();}
export function searchableSelect(select,label) {
  if(controls.has(select)){controls.get(select).sync();return controls.get(select).root;}
  const make=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n;};
  const root=make('div','photo-search-select'),trigger=make('button','photo-select-trigger'),panel=make('div','photo-select-panel'),value=make('span','photo-select-value');
  const search=make('input','photo-select-search'),list=make('div','photo-select-list'),empty=make('p','photo-search-empty');
  trigger.type='button';trigger.id=select.id+'-trigger';trigger.setAttribute('aria-label',label);trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');
  value.id=trigger.id+'-value';trigger.append(value);trigger.setAttribute('aria-describedby',value.id);
  list.id='photo-options-'+crypto.randomUUID();list.setAttribute('role','listbox');list.setAttribute('aria-label','Options — '+label);trigger.setAttribute('aria-controls',list.id);
  search.type='search';search.autocomplete='off';search.placeholder='Rechercher…';search.setAttribute('aria-label','Rechercher — '+label);search.setAttribute('aria-controls',list.id);
  empty.textContent='Aucun résultat';empty.setAttribute('role','status');empty.hidden=true;panel.hidden=true;
  let options=[...select.options].map(o=>({value:o.value,label:o.textContent})),matches=[],buttons=[],required=select.required;
  select.hidden=true;select.tabIndex=-1;select.setAttribute('aria-hidden','true');select.required=false;
  const isOpen=()=>!panel.hidden;
  function close(focus=false){panel.hidden=true;trigger.setAttribute('aria-expanded','false');root.classList.remove('is-open');if(active?.root===root)active=null;if(focus&&root.isConnected)trigger.focus();}
  function choose(value){if(trigger.matches(':disabled'))return;select.value=value;close(true);select.dispatchEvent(new Event('change',{bubbles:true}));}
  function paint(){
    required ||= select.required;select.required=false;trigger.setAttribute('aria-required',String(required));trigger.disabled=select.disabled;
    const selected=options.find(o=>o.value===select.value);
    value.textContent=selected?.label||options.find(o=>!o.value)?.label||'Choisir…';trigger.classList.toggle('is-placeholder',!select.value);
    if(trigger.matches(':disabled')){close(false);return;}
    if(!isOpen())return;
    const terms=searchText(search.value).split(/\s+/).filter(Boolean);
    matches=options.filter(o=>o.value&&terms.every(term=>searchText(o.label).includes(term)));
    list.replaceChildren();buttons=matches.map(o=>{
      const b=make('button','photo-select-option');b.type='button';b.tabIndex=-1;b.setAttribute('role','option');b.setAttribute('aria-selected',String(o.value===select.value));b.textContent=o.label;
      b.addEventListener('click',()=>choose(o.value));return b;
    });list.append(...buttons);empty.hidden=matches.length>0;
  }
  function focusAt(index){const b=buttons[(index+buttons.length)%buttons.length];b?.focus();b?.scrollIntoView({block:'nearest'});}
  function open(focusList=false,last=false){
    if(trigger.matches(':disabled'))return;
    if(active?.root!==root)active?.close(false);
    active={root,close};panel.hidden=false;trigger.setAttribute('aria-expanded','true');root.classList.add('is-open');search.value='';paint();
    if(focusList)focusAt(last?buttons.length-1:Math.max(0,matches.findIndex(o=>o.value===select.value)));else search.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest'});
  }
  const control={root,sync:paint,setOptions(rows,placeholder,disabled){
    const next=[{value:'',label:placeholder},...rows.map(o=>({value:String(o.id),label:o.label}))],selected=select.value;
    if(JSON.stringify(next)!==JSON.stringify(options)){options=next;search.value='';}
    select.replaceChildren();for(const o of options){const n=document.createElement('option');n.value=o.value;n.textContent=o.label;select.append(n);}
    select.value=selected;select.disabled=disabled;paint();
  }};
  controls.set(select,control);
  trigger.addEventListener('click',()=>isOpen()?close(false):open());
  trigger.addEventListener('keydown',event=>{
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();open(true,event.key==='ArrowUp'||event.key==='End');if(event.key==='Home')focusAt(0);}
    else if(event.key==='Escape'){event.preventDefault();close(true);}
  });
  search.addEventListener('input',paint);
  search.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();if(matches.length===1)choose(matches[0].value);else focusAt(0);}
    else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();focusAt(event.key==='ArrowDown'?0:buttons.length-1);}
    else if(event.key==='Escape'){event.preventDefault();close(true);}
  });
  list.addEventListener('keydown',event=>{
    const i=buttons.indexOf(document.activeElement);
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();focusAt(event.key==='Home'?0:event.key==='End'?buttons.length-1:i+(event.key==='ArrowDown'?1:-1));}
    else if(event.key==='Escape'){event.preventDefault();close(true);}
  });
  select.addEventListener('change',paint);
  if(!listening){
    listening=true;
    document.addEventListener('pointerdown',event=>{if(active&&!active.root.contains(event.target))active.close(false);});
    document.addEventListener('focusin',event=>{if(active&&!active.root.contains(event.target))active.close(false);});
  }
  panel.append(search,list,empty);root.append(trigger,panel,select);paint();return root;
}
export function setSearchableOptions(select,rows,placeholder,disabled) {
  const control=controls.get(select);
  if(control){control.setOptions(rows,placeholder,disabled);return;}
  const selected=select.value;select.replaceChildren();
  for(const row of [{id:'',label:placeholder},...rows]){const option=document.createElement('option');option.value=String(row.id);option.textContent=row.label;select.append(option);}
  select.value=selected;select.disabled=disabled;
}
