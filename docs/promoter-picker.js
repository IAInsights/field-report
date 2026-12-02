// Separate name and status columns, with keyboard navigation and native buttons.
export function promoterPicker(roster) {
  const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
  const root=make('details','promoter-picker');
  const trigger=make('summary','promoter-picker-trigger');
  trigger.setAttribute('aria-label','Ambassadeur');
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  const selected=make('span','promoter-picker-name','Sélectionner mon nom');
  const state=person=>person.submitted_today===true?'is-submitted':person.working_today===true?'is-today':'';
  const stateLabel=person=>person.submitted_today===true?'Rapport envoyé':person.working_today===true?'Prévu aujourd’hui':'';
  const badge=make('span','promoter-today');badge.hidden=true;
  trigger.append(selected,badge);
  const panel=make('div','promoter-picker-list');
  const searchBox=make('input','promoter-picker-search');
  searchBox.type='search';searchBox.placeholder='Rechercher un nom ou prénom';searchBox.setAttribute('aria-label','Rechercher un nom ou prénom');searchBox.autocomplete='off';
  Object.assign(searchBox.style,{width:'100%',minHeight:'44px',boxSizing:'border-box',position:'sticky',top:'0',zIndex:'1',background:'white',fontSize:'16px',marginBottom:'4px'});
  const list=make('div','promoter-picker-results');
  const empty=make('div','promoter-picker-empty','Aucun ambassadeur trouvé');empty.setAttribute('role','status');empty.hidden=true;empty.style.padding='10px 12px';
  list.id='promoters-'+crypto.randomUUID();list.setAttribute('role','listbox');list.setAttribute('aria-label','Ambassadeurs');
  trigger.setAttribute('aria-controls',list.id);
  root.value='';
  const names=new Map();for(const person of roster)names.set(person.name,(names.get(person.name)||0)+1);
  const buttons=roster.map(person=>{
    const label=person.name+(names.get(person.name)>1?' · GI '+person.id:'');
    const option=make('button','promoter-picker-option '+state(person));
    option.type='button';option.tabIndex=-1;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
    option.append(make('span','promoter-picker-name',label));
    if(stateLabel(person))option.append(make('span','promoter-today',stateLabel(person)));
    option.addEventListener('click',()=>{
      root.value=String(person.id);selected.textContent=label;badge.textContent=stateLabel(person);badge.hidden=!stateLabel(person);
      trigger.classList.toggle('is-today',state(person)==='is-today');
      trigger.classList.toggle('is-submitted',state(person)==='is-submitted');
      for(const item of buttons)item.setAttribute('aria-selected',String(item===option));
      root.open=false;trigger.focus();root.dispatchEvent(new Event('change',{bubbles:true}));
    });
    return option;
  });
  list.append(...buttons);panel.append(searchBox,list,empty);root.append(trigger,panel);
  const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').trim();
  let visible=buttons;
  const filter=()=>{
    const terms=normalize(searchBox.value).split(/\s+/).filter(Boolean);
    visible=buttons.filter((button,index)=>{
      const match=terms.every(term=>normalize(roster[index].name).includes(term));
      button.style.display=match?'':'none';return match;
    });
    empty.hidden=visible.length!==0;
  };
  searchBox.addEventListener('input',filter);
  searchBox.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();focusAt(event.key==='ArrowDown'?0:visible.length-1);}
    else if(event.key==='Escape'){event.preventDefault();root.open=false;trigger.focus();}
    else if(event.key==='Enter'){event.preventDefault();if(visible.length===1)visible[0].click();else focusAt(0);}
  });
  const focusAt=index=>{const item=visible[(index+visible.length)%visible.length];item?.focus();item?.scrollIntoView({block:'nearest'});};
  trigger.addEventListener('keydown',event=>{
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();root.open=true;
      const chosen=buttons.findIndex(b=>b.getAttribute('aria-selected')==='true');
      focusAt(event.key==='End'||event.key==='ArrowUp'?buttons.length-1:event.key==='Home'?0:Math.max(0,chosen));
    }
  });
  let search='',searchAt=0;
  list.addEventListener('keydown',event=>{
    const index=visible.indexOf(document.activeElement);
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();focusAt(event.key==='Home'?0:event.key==='End'?visible.length-1:index+(event.key==='ArrowDown'?1:-1));
    } else if(event.key==='Escape'){event.preventDefault();root.open=false;trigger.focus();}
    else if(event.key==='Tab'){root.open=false;trigger.focus();}
    else if(event.key.length===1&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key!==' '){
      search=Date.now()-searchAt>800?event.key:search+event.key;searchAt=Date.now();
      const match=visible.findIndex(button=>normalize(button.querySelector('.promoter-picker-name').textContent).startsWith(normalize(search)));
      if(match>=0){event.preventDefault();focusAt(match);}
    }
  });
  root.addEventListener('toggle',()=>{trigger.setAttribute('aria-expanded',String(root.open));if(root.open){searchBox.value='';filter();searchBox.focus();}});
  root.addEventListener('focusout',event=>{if(!root.contains(event.relatedTarget))root.open=false;});
  return root;
}
