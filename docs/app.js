import {api,manageResults,sharedResults,testPlanningSql,planningSync,session,logout,signInWithPassword,signInFromInput,consumeCallback,pendingEmail,authMessage} from './auth.js?v=zurich1';
import {promoterListUrl,renderAdmin} from './admin.js?v=manager6';
import {renderReports,renderResults} from './results.js?v=20261201-categories1';
import {appendReceipts} from './receipts.js?v=20261204-availability1';
import {renderTerrain} from './terrain.js?v=20261202-mobile-ui1';
import {usesPlanningLocations} from './planning.js?v=20261130-terminals1';
import {icon} from './icons.js';
import {photoContext,uploadPhotos} from './auth.js?v=zurich1';
import {renderPhotos,clearPhotoDraft,photoBusy,hasPhotoDraft} from './photos.js?v=20261204-photo-recap1';

const main=document.getElementById('main'), nav=document.getElementById('nav');
let me=null, renderIndex=0, timer;
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function btn(text,cb,cls='btn secondary'){const b=node('button',cls,text);b.type='button';b.addEventListener('click',cb);return b;}
function toast(message){const n=document.getElementById('toast');n.textContent=message;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>{n.hidden=true;},3500);}
const ui={icon,toast,get storageKey(){return session()?.user?.id||'';}};
const actionUrl=(slug)=>{const url=new URL('./',location.href);url.searchParams.set('report',slug);return url;};
const isPlanningManager=()=>me?.admin===true && String(me.email||'').trim().toLowerCase()==='ialmeida@globe-groupe.com' && session()?.user?.email?.toLowerCase()==='ialmeida@globe-groupe.com';
async function copyLink(report){
  if(!report.published_version)throw Error('Publie le rapport pour obtenir son lien terrain.');
  const link=actionUrl(report.slug).href;
  try{await navigator.clipboard.writeText(link);toast('Lien terrain copié.');}
  catch{const d=node('dialog','dialog-card');const l=node('label','field','Lien terrain');const input=node('input');input.readOnly=true;input.value=link;l.append(input);d.append(l,btn('Fermer',()=>d.close()));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();input.select();}
}
function go(view='reports',id){if(photoBusy()||zurichBusy()){toast('Please wait until the photo upload finishes.');return;}const url=new URL('./',location.href);if(view==='terrain')url.searchParams.set('report',id);else if(view!=='reports'){url.searchParams.set('view',view);if(id)url.searchParams.set('id',id);}history.pushState(null,'',url);void render();}
function clientUrl(token) {
  const url=new URL('./',location.href);url.searchParams.set('view','client');
  url.hash=new URLSearchParams({partage:token}).toString();
  return url.href;
}
document.addEventListener('click',event=>{
  const menu=nav.querySelector('details[open]');
  if(menu&&!menu.contains(event.target))menu.open=false;
});
nav.addEventListener('keydown',event=>{
  const menu=nav.querySelector('details[open]');
  if(menu&&event.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}
});
function drawNav(){
  const role=document.getElementById('account-role');
  role.textContent=session()&&me?(me.admin?'Manager':'Promoter'):'';
  role.hidden=!role.textContent;
  nav.replaceChildren();nav.classList.toggle('member-nav',!me?.admin);if(!session())return;
  const email=session().user.email||'';const home=btn(me?.admin?'Formulaires':'My reports',()=>go(),'nav-link');
  home.prepend(icon('grid',17));home.title=home.textContent;home.setAttribute('aria-label',home.textContent);const profile=node('span','profile-chip');profile.title=email;const initials=(email.split('@')[0]||'').slice(0,2).toUpperCase();profile.append(node('span','avatar',initials),node('span','profile-name',email));
  const exit=btn('',async()=>{if(photoBusy()||zurichBusy()){toast('Please wait until the photo upload finishes.');return;}if(hasPhotoDraft()&&!window.confirm('Sign out and discard the photos selected in this tab?'))return;clearPhotoDraft();try{await logout();}catch{ /* local session already cleared */ }me=null;void render();},'nav-icon');
  exit.title=me?.admin?'Se déconnecter':'Sign out';exit.setAttribute('aria-label',exit.title);exit.append(icon('logout'));nav.append(home);
  if(me?.admin && email.toLowerCase()==='ialmeida@globe-groupe.com') {
    const reports=btn('Rapports',()=>go('rapports'),'nav-link');
    reports.prepend(icon('chart',17));reports.title='Rapports reçus et liens clients';
    if(['rapports','resultats'].includes(new URL(location.href).searchParams.get('view')))reports.setAttribute('aria-current','page');
    nav.append(reports);
  }
  const photos=btn('Add photos',()=>go('photos'),'nav-link photo-nav');
  photos.prepend(icon('upload',17));photos.title='Add photos';photos.setAttribute('aria-label','Add photos');
  if(new URL(location.href).searchParams.get('view')==='photos')photos.setAttribute('aria-current','page');
  if(me?.admin)nav.append(photos);nav.append(profile);
  if(isPlanningManager()) {
    const planning=btn('Planning SQL',()=>go('planning'),'nav-link');
    planning.prepend(icon('grid',17));planning.title='Connexion et actualisation du planning SQL';
    planning.setAttribute('aria-label','Planning SQL');
    if(new URL(location.href).searchParams.get('view')==='planning')planning.setAttribute('aria-current','page');
    nav.append(planning);
  }
  if(me?.admin){
    const links=node('nav','manager-links');
    links.setAttribute('aria-label','Navigation manager');
    const menu=node('details','manager-menu'),summary=node('summary','','Menu');
    menu.append(summary,links);
    for(const link of nav.querySelectorAll('.nav-link'))links.append(link);
    const actions=node('div','manager-actions');
    if(email.toLowerCase()==='ialmeida@globe-groupe.com'){
      const received=btn('Rapports reçus',()=>go('rapports'),'btn secondary');
      received.prepend(icon('chart',17));actions.append(received);
    }
    const create=btn('Créer un rapport',()=>go('editor'),'btn primary');
    create.prepend(icon('plus',17));actions.append(create);
    nav.replaceChildren(actions,menu,profile);
  }
  nav.append(exit);
}
function appendPlanningSync(panel,isCurrent) {
  const block=node('div','field'),summary=node('p','muted'),frequency=node('p','muted');
  const message=node('p','notice','Chargement de la dernière actualisation…');
  message.setAttribute('role','status');message.setAttribute('aria-live','polite');
  const paris=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'});
  const number=new Intl.NumberFormat('fr-FR');
  let monitor=0,pollTimer,deadlineTimer;
  function stopMonitoring(){monitor++;clearTimeout(pollTimer);clearTimeout(deadlineTimer);}
  function failure(error,text) {
    message.className='notice error';
    message.textContent=error?.status===401?'Ta session a expiré. Reconnecte-toi pour continuer.':error?.status===403?'L’actualisation du planning est réservée au manager.':text;
    update.disabled=true;verify.hidden=false;verify.disabled=false;block.removeAttribute('aria-busy');
  }
  function paint(value) {
    const states=[null,'queued','running','staged','succeeded','failed','expired'];
    if(!value||typeof value.ok!=='boolean'||typeof value.running!=='boolean'||typeof value.enabled!=='boolean'||!states.includes(value.last_status))throw Error('Statut indisponible.');
    verify.hidden=true;update.disabled=value.running;
    update.textContent=value.running?'Actualisation en cours…':'Actualiser le planning';
    block.setAttribute('aria-busy',String(value.running));
    const date=value.last_success_at?new Date(value.last_success_at):null;
    const hasDate=date&&!Number.isNaN(date.getTime());
    summary.textContent=hasDate?'Dernière actualisation réussie : '+paris.format(date)+' (heure de Paris).':'Aucune actualisation réussie pour le moment.';
    const rows=Number(value.row_count),people=Number(value.promoter_count);
    if(hasDate&&value.row_count!==null&&value.promoter_count!==null&&Number.isSafeInteger(rows)&&rows>=0&&Number.isSafeInteger(people)&&people>=0)summary.textContent+=' '+number.format(rows)+' créneau'+(rows===1?'':'x')+' · '+number.format(people)+' ambassadeur'+(people===1?'':'s')+'.';
    frequency.textContent=value.schedule_enabled?'Actualisation automatique toutes les heures.':'Actualisation automatique inactive.';
    message.className=!value.ok||['failed','expired'].includes(value.last_status)?'notice error':'notice';
    const text=value.running?(value.last_status==='queued'?'Actualisation demandée. Le planning va être récupéré.':'Actualisation du planning en cours…'):value.last_status==='failed'?'La dernière actualisation a échoué. Le dernier planning disponible est conservé.':value.last_status==='expired'?'L’actualisation n’a pas abouti dans le délai prévu. Le dernier planning disponible est conservé.':!value.ok?'L’actualisation est indisponible. Le dernier planning disponible est conservé.':value.last_status==='staged'?'Initialisation en cours. Le nouveau planning attend sa validation.':!value.enabled?'Initialisation du planning en cours.':value.last_status==='succeeded'?'Planning à jour.':'Le planning peut être actualisé.';
    if(message.textContent!==text)message.textContent=text;
  }
  function watch() {
    stopMonitoring();const current=monitor;
    deadlineTimer=setTimeout(()=>{
      if(!isCurrent()||current!==monitor)return;
      stopMonitoring();
      message.textContent='L’actualisation est toujours en cours. Vérifie son statut dans quelques instants.';
      verify.hidden=false;verify.disabled=false;block.removeAttribute('aria-busy');
    },90000);
    const tick=async()=>{
      if(!isCurrent()||current!==monitor){stopMonitoring();return;}
      try {
        const value=await planningSync('status');
        if(!isCurrent()||current!==monitor)return;
        paint(value);
        if(value.running)pollTimer=setTimeout(tick,5000);else stopMonitoring();
      } catch(error) {
        if(!isCurrent()||current!==monitor)return;
        stopMonitoring();failure(error,'Le suivi de l’actualisation est indisponible. Le dernier planning disponible est conservé.');
      }
    };
    pollTimer=setTimeout(tick,5000);
  }
  async function readStatus() {
    stopMonitoring();const current=monitor;
    update.disabled=true;verify.disabled=true;block.setAttribute('aria-busy','true');
    try {
      const value=await planningSync('status');
      if(!isCurrent()||current!==monitor)return;
      paint(value);if(value.running)watch();
    } catch(error) {
      if(isCurrent()&&current===monitor)failure(error,'Le statut du planning est indisponible. Réessaie dans quelques instants.');
    }
  }
  const update=btn('Actualiser le planning',async()=>{
    if(update.disabled)return;
    stopMonitoring();const current=monitor;
    update.disabled=true;verify.hidden=true;block.setAttribute('aria-busy','true');
    message.className='notice';message.textContent='Demande d’actualisation du planning…';
    try {
      const value=await planningSync('run');
      if(!isCurrent()||current!==monitor)return;
      paint(value);if(value.running)watch();
    } catch(error) {
      if(isCurrent()&&current===monitor)failure(error,'La demande d’actualisation n’a pas pu être confirmée. Vérifie son statut avant de réessayer. Le dernier planning disponible est conservé.');
    }
  },'btn primary');
  const verify=btn('Vérifier le statut',()=>readStatus(),'btn ghost');verify.hidden=true;update.disabled=true;
  const actions=node('div','actions');actions.append(update,verify);
  block.append(node('h3','','Actualisation du planning'),summary,frequency,message,actions);panel.append(block);
  void readStatus();
}
function appendSqlPreflight(root,isCurrent) {
  const panel=node('section','admin-panel');
  const status=node('p','notice','Connexion à vérifier.');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const button=btn('Tester la connexion SQL',async()=>{
    if(button.disabled)return;
    button.disabled=true;panel.setAttribute('aria-busy','true');
    status.className='notice';status.textContent='Vérification de la connexion et du planning EXTIME…';
    try {
      const result=await testPlanningSql();
      if(!isCurrent())return;
      const known=['connected','not_configured','timeout','sql_authentication_failed','sql_permission_denied','sql_schema_mismatch','planning_read_failed','connection_failed','driver_unavailable','unexpected_sql_result'];
      if(!known.includes(result?.status)||typeof result?.message!=='string')throw Error('Réponse indisponible.');
      status.className=result.ok?'notice':'notice error';status.textContent=result.message;
    } catch(error) {
      if(!isCurrent())return;
      status.className='notice error';
      status.textContent=error?.status===401?'Ta session a expiré. Reconnecte-toi pour lancer le test.':error?.status===403?'Ce test est réservé au manager du rapport.':'Le test n’a pas pu être lancé. Réessaie dans quelques instants.';
    } finally {
      if(isCurrent()){button.disabled=false;panel.removeAttribute('aria-busy');}
    }
  });
  const configure=node('a','btn ghost','Configurer les identifiants');
  configure.href='https://supabase.com/dashboard/project/qooytgsjjzvkqaumoqmw/functions/secrets';
  configure.target='_blank';configure.rel='noopener noreferrer';
  const actions=node('div','actions');actions.append(button,configure);
  panel.append(node('h2','','Connexion au planning SQL'));
  appendPlanningSync(panel,isCurrent);
  panel.append(node('h3','','Vérification de la connexion'),node('p','','Ce test vérifie l’accès au planning EXTIME. Il ne lance aucune importation.'),status,actions);
  root.append(panel);
}
function login(container,initialError=''){
  const slug=new URL(location.href).searchParams.get('report');
  container.className='auth-layout';
  container.innerHTML=`<div class="welcome"><div class="welcome-grid" aria-hidden="true"></div><div class="welcome-text"><p class="eyebrow light">GLOBE TRAVEL RETAIL</p><h1>Rapports<br><em>terrain.</em></h1><p>Un espace pour vos formulaires, vos shifts et vos observations terrain.</p></div><div class="globe-art" aria-hidden="true"><i></i><i></i><i></i><i></i><span></span><span></span><span></span></div></div>
  <section class="login-side"><div class="login-inner"><div class="login-symbol" aria-hidden="true"></div><div id="login-content"></div></div></section>`;
  container.querySelector('.login-symbol').append(icon('lock',23));
  const inner=container.querySelector('#login-content');
  let email='',busy=false;
  function errorMessage(e){const s=inner.querySelector('[role=alert]');s.hidden=false;s.textContent=authMessage(e);}
  function start(err=''){
    inner.innerHTML=`<h2>Connexion</h2><p class="intro-copy">Utilisez l’adresse e-mail et le mot de passe de votre compte.</p><form method="post"><label class="field"><span>Adresse e-mail</span><input type="email" autocomplete="username" inputmode="email" placeholder="nom@entreprise.com" required></label><label class="field"><span>Mot de passe</span><input type="password" autocomplete="current-password" required></label><p class="notice error" role="alert" hidden></p><button class="btn primary full" type="submit">Se connecter</button></form>`;
    const form=inner.querySelector('form'),input=form.querySelector('input[type=email]'),password=form.querySelector('input[type=password]'),b=form.querySelector('button');
    input.value=email;
    const recovery=btn('J’ai déjà un code',()=>{
      if(busy)return;
      email=input.value.trim();password.value='';useCode();
    },'btn ghost resend');
    inner.append(recovery);
    if(slug){const context=node('p','link-context','Rapport demandé · '+slug);inner.prepend(context);}
    if(err)errorMessage(err);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||!form.reportValidity())return;
      busy=true;b.disabled=true;b.textContent='Connexion en cours…';
      form.querySelector('[role=alert]').hidden=true;
      email=input.value.trim();
      try{await signInWithPassword(email,password.value);password.value='';await render();}
      catch(ex){errorMessage(ex);}
      finally{busy=false;b.disabled=false;b.textContent='Se connecter';}
    };
  }
  function useCode(){
    inner.replaceChildren();
    inner.append(node('h2','','Utiliser mon lien ou mon code'));
    const form=node('form');
    form.append(node('p','intro-copy','Saisissez le code du dernier e-mail reçu. Si le message contient un lien de connexion à la place, copiez ce lien avant de l’ouvrir, puis collez-le ici.'));
    const valueField=node('label','field','Lien ou code du dernier e-mail');
    const input=node('input');
    input.type='password';input.required=true;input.autocomplete='one-time-code';input.spellcheck=false;
    valueField.append(input);
    const emailField=node('label','field','Adresse e-mail ayant reçu le code');
    const emailInput=node('input');
    emailInput.type='email';emailInput.autocomplete='email';emailInput.inputMode='email';emailInput.value=email||pendingEmail();
    emailField.append(emailInput);emailField.hidden=true;emailInput.disabled=true;
    function updateEmailField() {
      const numeric=/^[0-9]{1,10}$/.test(input.value.trim());
      emailField.hidden=!numeric;emailInput.disabled=!numeric;emailInput.required=numeric;
    }
    input.addEventListener('input',updateEmailField);
    const valid=node('button','btn primary full','Se connecter');valid.type='submit';
    const err=node('p','notice error');err.hidden=true;err.setAttribute('role','alert');
    form.append(valueField,emailField,err,valid);
    form.onsubmit=async e=>{
      e.preventDefault();updateEmailField();
      if(busy||!form.reportValidity())return;
      busy=true;valid.disabled=true;err.hidden=true;
      try{await signInFromInput(input.value,emailInput.value);input.value='';await render();}
      catch(ex){errorMessage(ex);}
      finally{busy=false;valid.disabled=false;}
    };
    const back=btn('Se connecter avec un mot de passe',()=>{if(!busy){start();inner.querySelector('input').focus();}},'btn ghost resend');
    inner.append(form,back);input.focus();
  }
  start(initialError);
}
async function preview(report){
  const d=node('dialog','preview-dialog');d.setAttribute('aria-label','Aperçu du rapport');document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  const container=node('div','preview-shell');d.append(container);
  if(usesPlanningLocations(report)){
    report={...report};
    const ids=report.config.campaign_ids||[];
    const requests=[];
    const loadList=(action,key,errorKey)=>{
      if(Array.isArray(report[key]))return;
      if(!ids.length){report[key]=[];return;}
      requests.push(api(action,{campaign_ids:ids}).then(rows=>{report[key]=rows;}).catch(()=>{
        report[key]=[];report[errorKey]=true;
      }));
    };
    loadList('campaign_locations','preview_locations','preview_location_error');
    if(report.slug==='extime-hospitality')loadList('campaign_promoters','preview_promoters','preview_promoter_error');
    const status=node('p','waiting','Chargement du planning GI…');container.append(status);
    await Promise.all(requests);
    if(!d.open)return;
    status.remove();
  }
  await renderTerrain(container,{report,preview:true,ui,api:()=>Promise.reject(Error('Aperçu uniquement.')),onExit:()=>d.close()});
}
function errorPanel(root,e){root.replaceChildren();const p=node('section','admin-panel');p.append(node('h2','',me?.admin?'Impossible d’ouvrir cette page':'Unable to open this page'),node('p','notice error',e.message),btn(me?.admin?'Réessayer':'Try again',()=>render()),btn(me?.admin?'Mes rapports':'My reports',()=>go(),'btn ghost'));root.append(p);}
async function previewShiftReport(root, report) {
  const place = report.config.terminals?.[0];
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'
  }).format(new Date());
  const previewSession = {
    id:crypto.randomUUID(), collection_mode:'shift_report', config:report.config,
    assignment_day:day, terminal:place?.value || 'preview', terminal_label:place?.label || 'Lieu de démonstration',
    started_at:new Date().toISOString(), draft_rev:0, report_draft:null
  };
  return renderTerrain(root, {
    report, ui, preview:true, previewSession,
    api:() => Promise.reject(Error('Aperçu uniquement.')),
    onExit:() => go('editor',report.id)
  });
}
import {zurichProfile} from './auth.js?v=zurich1';
let zurichBusy=()=>false;
async function buildZurichCard(manager){
  let profile;
  try{profile=await zurichProfile();}catch(e){console.warn('Zurich schedule unavailable');return null;}
  if(!profile)return null;
  const slot=profile.slots[0],live=profile.admin||(slot?.mine&&Math.abs(Date.parse(slot.day)-Date.parse(profile.today))<=86400000);
  const card=node('article',manager?'report-card':'admin-panel');
  card.dataset.search='Bollinger Zurich Store Check Delamain ZRH ZRHL1 ZRHL2 '+profile.campaign;
  const open=()=>go('bollinger');
  if(!manager){
    card.append(icon('clipboard-list',25),node('h2','','Bollinger Zurich Store Check'));
    if(slot)card.append(node('p','report-availability muted',slot.day+' · '+slot.name));
    const button=btn(live?'Open report':'Preview report',open,'btn primary');
    button.disabled=!slot;card.append(button);return card;
  }
  const art=node('div','card-art kind-extime');
  art.setAttribute('aria-hidden','true');
  art.append(node('div','art-orbit'),node('div','art-line'),node('strong','art-mark','BOLLINGER'));
  const body=node('div','card-body'),heading=node('div','card-heading'),pill=node('span','status-pill published','Publié');
  pill.prepend(node('i'));heading.append(node('span','card-type','Store Check'),pill);
  const h=node('h3'),title=btn('Bollinger Zurich Store Check',open,'card-title');
  title.disabled=!slot;h.append(title);
  const next=profile.slots.filter(s=>s.day>=profile.today).sort((a,b)=>a.day.localeCompare(b.day))[0];
  const date=next?next.day.split('-').reverse().join('.'):'';
  body.append(heading,h,node('p','slug-label','/bollinger-zurich'),node('div','card-meta','Bollinger & Delamain · ZRHL1 et ZRHL2'),
    node('p','card-meta','Campagne '+profile.campaign+' · '+(next?'Visite du '+date:'Aucune visite à venir')));
  if(profile.admin){
    const row=node('div','actions'),settings=btn('Configurer la campagne',()=>{panel.hidden=!panel.hidden;settings.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)input.focus();});
    settings.prepend(icon('activity',16));settings.setAttribute('aria-expanded','false');row.append(settings);
    const panel=node('div','field'),label=node('label','field','ID de campagne GI'),input=node('input');
    input.type='number';input.min='1';input.value=profile.campaign;label.append(input);panel.hidden=true;
    panel.append(label,btn('Enregistrer',async()=>{
      if(!Number.isSafeInteger(+input.value)||+input.value<1)return toast('Identifiant incorrect');
      try{await zurichProfile(+input.value);await render();}catch(e){toast(e.message);}
    }));body.append(row,panel);
  }
  const actions=node('div','card-actions'),primary=btn(slot?(live?'Ouvrir la collecte':'Aperçu du formulaire'):'Aucune visite planifiée',open,'btn primary');
  primary.disabled=!slot;primary.style.flex='1 0 100%';
  const link=btn('Copier le lien terrain',async()=>{
    const url=new URL('./?view=bollinger',location.href).href;
    try{await navigator.clipboard.writeText(url);toast('Lien terrain copié.');}
    catch{window.prompt('Lien terrain',url);}
  });link.prepend(icon('link',16));
  actions.append(primary,link);body.append(actions);card.append(art,body);return card;
}
async function showZurich(area,isCurrent){
  const [profile,mod]=await Promise.all([zurichProfile(),import('./zurich.js?v=window10')]);
  if(!isCurrent())return;
  if(!profile?.slots.length)throw Error('No Zurich visit assigned to this account.');
  document.documentElement.lang='en';document.title='Bollinger Zurich · Field Report';
  zurichBusy=()=>mod.busy;
  const pick=node('select'),label=node('label','field','Scheduled visit');
  profile.slots.forEach(s=>pick.append(node('option','',s.day+' · '+s.name)));
  label.append(pick);
  const body=node('div'),bar=node('div','zrh-toolbar');
  bar.append(btn('‹ My reports',()=>go()),label);area.replaceChildren(bar,body);
  let current=0;
  function draw(){const host=node('div');body.replaceChildren(host);mod.renderZurich(host,profile,profile.slots[current],()=>{if(isCurrent())go();});}
  pick.onchange=()=>{if(mod.busy||!confirm('Switch visit and clear the current form?')){pick.selectedIndex=current;return;}current=pick.selectedIndex;draw();};
  draw();
}
async function memberReports(root){
  const rows=await api('reports');if(!root.isConnected)return;
  root.classList.add('member-reports');
  root.replaceChildren(node('h1','member-reports-title','My reports'));
  const grid=node('div','report-grid');
  for(const r of rows){const c=node('article','admin-panel'),open=btn('Open report',()=>go('terrain',r.slug),'btn primary');c.append(icon('clipboard-list',25),node('h2','',r.title));
    const period=r.available_from && r.available_to ? `Available from ${r.available_from} until ${r.available_to}`
      : r.available_from ? `Available from ${r.available_from} · No end date`
      : r.available_to ? `Available until ${r.available_to} · No start date`
      : 'Always available · No date restrictions';
    c.append(node('p','report-availability muted',period));
    if(r.available_now===false){open.disabled=true;open.textContent='Unavailable';c.append(node('p','report-availability-status','Currently unavailable'));}
    c.append(open);grid.append(c);}
  const photos=node('article','admin-panel');photos.append(icon('upload',25),node('h2','','Pictures'),btn('Add photos',()=>go('photos'),'btn primary'));grid.append(photos);root.append(grid);
  const zurich=await buildZurichCard(false);if(!root.isConnected)return;if(zurich)grid.insertBefore(zurich,photos);
  if(!rows.length&&!zurich)root.append(node('p','empty-state zurich-empty','No reports assigned to this account. Contact your operation manager for access.'));
}
async function render(){
  const ix=++renderIndex;const area=node('div','workspace');main.replaceChildren(area);
  const url=new URL(location.href),view=url.searchParams.get('view')||'reports';
  const isCurrent=()=>ix===renderIndex&&area.isConnected;
  const homeLink=document.getElementById('home');
  if(view==='client'){
    document.documentElement.lang='fr';document.getElementById('account-role').hidden=true;nav.replaceChildren();homeLink.removeAttribute('href');homeLink.setAttribute('aria-label','GLOBE Travel Retail · Field Reports');
    document.title='Rapport client · Field Report';
    const token=new URLSearchParams(url.hash.slice(1)).get('partage');
    await renderResults(area,{load:()=>token?sharedResults(token):null,isCurrent,onLoaded:r=>{document.title=r.title+' · Field Report';}});
    return;
  }
  homeLink.href='./';homeLink.setAttribute('aria-label','GLOBE Travel Retail · Field Reports, home');drawNav();
  if(!session()){me=null;login(area);return;}
  area.append(node('p','waiting','Loading your workspace…'));
  let focusedSection=false;
  try {
    me=await api('me');if(ix!==renderIndex)return;document.documentElement.lang=(!me.admin && !url.searchParams.get('report'))||view==='photos'?'en':'fr';drawNav();
    const slug=url.searchParams.get('report'),id=url.searchParams.get('id');
    if(view==='bollinger'){await showZurich(area,isCurrent);}
    else if(view==='photos'){
      document.title='Add photos · Field Report';
      await renderPhotos(area,{load:photoContext,upload:uploadPhotos,userId:session().user.id,isCurrent,onHome:()=>go()});
    }
    else if(view==='planning'){
      document.title='Planning SQL · Field Report';
      area.replaceChildren();
      if(isPlanningManager()) {
        area.append(node('p','eyebrow','Administration'),node('h1','','Planning SQL'),node('p','planning-intro muted','Consulte la dernière actualisation du planning EXTIME et vérifie la connexion.'));
        appendSqlPreflight(area,isCurrent);
      } else {
        area.append(node('p','notice','La connexion au planning SQL est réservée au manager.'),btn('Mes rapports',()=>go()));
      }
    }
    else if(view==='rapports'||view==='resultats'){
      document.title='Rapports · Field Report';
      if(!me.admin||session()?.user?.email?.toLowerCase()!=='ialmeida@globe-groupe.com') {
        area.replaceChildren(node('p','notice','La consultation des rapports reçus est réservée au manager.'),btn('Mes formulaires',()=>go()));
      } else if(view==='rapports') {
        await renderReports(area,{manage:manageResults,openResult:reportId=>go('resultats',reportId),clientUrl,isCurrent});
      } else {
        await renderResults(area,{load:()=>manageResults('view',id),onBack:()=>go('rapports'),isCurrent,onLoaded:r=>{
          document.title=r.title+' · Rapports';appendReceipts(area,id,manageResults,isCurrent);
        }});
      }
    }
    else if(slug){
      const report=await api('report',{slug});if(ix!==renderIndex)return;
      area.replaceChildren();document.title=report.title+' · Field Report';
      if(view==='apercu' && slug==='extime-hospitality' && report.config?.mode==='shift'){
        if(me.admin) await previewShiftReport(area,report);
        else area.append(node('p','notice','Cet aperçu est réservé au manager.'),btn('Ouvrir mon rapport',()=>go('terrain',slug)));
        return;
      }
      let terrain=area;
      const rosterUrl=me.admin && promoterListUrl(report);
      if(rosterUrl){
        const link=node('a','btn secondary','Voir les promoteurs');link.href=rosterUrl;
        const controls=node('div','actions');
        controls.append(link,btn('Tester en aperçu',()=>preview(report)));
        terrain=node('div');area.append(controls,terrain);
      }
      await renderTerrain(terrain,{api,report,preview:false,onExit:()=>go(),ui});
    }
    else if(me.admin){
      document.title='Mes rapports · Field Report';
      const zurichCard=view==='reports'?await buildZurichCard(true):null;
      if(!isCurrent())return;
      focusedSection=await renderAdmin(area,{zurichCard,api,view,id,section:url.hash.slice(1),ui,onNavigate:go,preview,openAccess:r=>go('access',r.id),copyLink});

    }
    else{document.title='My reports · Field Report';await memberReports(area);}
  }catch(e){if(ix===renderIndex)errorPanel(area,e);}
  if(ix===renderIndex&&!focusedSection)window.scrollTo(0,0);
}
window.addEventListener('popstate',()=>render());
window.addEventListener('hashchange',()=>{
  if(new URL(location.href).searchParams.get('view')==='client')void render();
});
window.addEventListener('pageshow',event=>{
  if(event.persisted && new URL(location.href).searchParams.get('view')==='client')void render();
});
window.addEventListener('field:signout',()=>{clearPhotoDraft();me=null;void render();});
window.addEventListener('beforeunload',event=>{if(hasPhotoDraft()){event.preventDefault();event.returnValue='';}});
document.getElementById('home').onclick=e=>{e.preventDefault();if(new URL(location.href).searchParams.get('view')!=='client')go();};
document.querySelector('.skip').onclick=e=>{e.preventDefault();main.focus();};
try {
  const route=new URL(location.href).searchParams;
  const callback=route.get('view')==='client'?'none':await consumeCallback((current,incoming)=>window.confirm('Cet onglet utilise le compte '+current+'. Ouvrir la session du compte '+incoming+' ?'));
  if(callback==='authenticated'&&!route.has('report')&&!route.has('view')){
    try{const slug=sessionStorage.getItem('field-report.after-login');if(slug)history.replaceState(null,'',actionUrl(slug));}catch{/* optional routing hint */}
  }
  if(session())try{sessionStorage.removeItem('field-report.after-login');}catch{/* session storage unavailable */}
  await render();
}catch(e){
  if(session()){await render();toast(authMessage(e));}
  else{main.replaceChildren();const area=node('div');main.append(area);login(area,e);}
}
