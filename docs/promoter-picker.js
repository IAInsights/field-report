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
  const list=make('div','promoter-picker-list');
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
  list.append(...buttons);root.append(trigger,list);
  const focusAt=index=>{const item=buttons[(index+buttons.length)%buttons.length];item?.focus();item?.scrollIntoView({block:'nearest'});};
  trigger.addEventListener('keydown',event=>{
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();root.open=true;
      const chosen=buttons.findIndex(b=>b.getAttribute('aria-selected')==='true');
      focusAt(event.key==='End'||event.key==='ArrowUp'?buttons.length-1:event.key==='Home'?0:Math.max(0,chosen));
    }
  });
  let search='',searchAt=0;
  list.addEventListener('keydown',event=>{
    const index=buttons.indexOf(document.activeElement);
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();focusAt(event.key==='Home'?0:event.key==='End'?buttons.length-1:index+(event.key==='ArrowDown'?1:-1));
    } else if(event.key==='Escape'){event.preventDefault();root.open=false;trigger.focus();}
    else if(event.key==='Tab'){root.open=false;trigger.focus();}
    else if(event.key.length===1&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key!==' '){
      search=Date.now()-searchAt>800?event.key:search+event.key;searchAt=Date.now();
      const match=roster.findIndex(p=>p.name.toLocaleLowerCase('fr').startsWith(search.toLocaleLowerCase('fr')));
      if(match>=0){event.preventDefault();focusAt(match);}
    }
  });
  root.addEventListener('toggle',()=>{trigger.setAttribute('aria-expanded',String(root.open));if(root.open)focusAt(Math.max(0,buttons.findIndex(b=>b.getAttribute('aria-selected')==='true')));});
  root.addEventListener('focusout',event=>{if(!root.contains(event.relatedTarget))root.open=false;});
  return root;
}
