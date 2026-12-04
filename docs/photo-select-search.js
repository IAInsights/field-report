// Keep native selects for mobile/keyboard access; filter their choices with a
// labelled search field. Searching never silently clears an existing selection.
const controls=new WeakMap();
export const searchText=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').trim();
export function searchableSelect(select,label) {
  if(controls.has(select))return controls.get(select).root;
  const root=document.createElement('div');root.className='photo-search-select';
  const search=document.createElement('input');search.type='search';search.autocomplete='off';search.placeholder='Rechercher…';search.setAttribute('aria-label','Rechercher — '+label);
  const empty=document.createElement('span');empty.className='photo-search-empty';empty.textContent='Aucun résultat';empty.setAttribute('role','status');empty.hidden=true;
  let options=[...select.options].map(o=>({value:o.value,label:o.textContent})),matches=[];
  function paint(){
    const selected=select.value,terms=searchText(search.value).split(/\s+/).filter(Boolean);
    matches=options.filter(o=>o.value&&terms.every(term=>searchText(o.label).includes(term)));
    select.replaceChildren();
    for(const o of options.filter(o=>!o.value||o.value===selected||matches.includes(o))){const option=document.createElement('option');option.value=o.value;option.textContent=o.label;select.append(option);}
    select.value=selected;empty.hidden=!search.value||matches.length>0;search.disabled=select.disabled;
  }
  const control={root,setOptions(next,placeholder,disabled){
    const nextOptions=[{value:'',label:placeholder},...next.map(o=>({value:String(o.id),label:o.label}))];
    if(JSON.stringify(nextOptions)!==JSON.stringify(options)){options=nextOptions;search.value='';}
    select.disabled=disabled;paint();
  }};
  controls.set(select,control);search.addEventListener('input',paint);
  search.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();if(matches.length===1){select.value=matches[0].value;select.dispatchEvent(new Event('change',{bubbles:true}));}}
    if(event.key==='Escape'){event.preventDefault();search.value='';paint();}
  });
  select.addEventListener('change',paint);root.append(search,select,empty);paint();return root;
}
export function setSearchableOptions(select,rows,placeholder,disabled) {
  const control=controls.get(select);
  if(control){control.setOptions(rows,placeholder,disabled);return;}
  const selected=select.value;select.replaceChildren();
  for(const row of [{id:'',label:placeholder},...rows]){const option=document.createElement('option');option.value=String(row.id);option.textContent=row.label;select.append(option);}
  select.value=selected;select.disabled=disabled;
}
