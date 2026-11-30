import {api,session,logout,sendLink,signInFromInput,consumeCallback,pendingEmail,authMessage} from './auth.js?v=20261130-auth2';
import {renderAdmin} from './admin.js';
import {renderTerrain} from './terrain.js';
import {icon} from './icons.js';

const main=document.getElementById('main'), nav=document.getElementById('nav');
let me=null, renderIndex=0, timer;
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function btn(text,cb,cls='btn secondary'){const b=node('button',cls,text);b.type='button';b.addEventListener('click',cb);return b;}
function toast(message){const n=document.getElementById('toast');n.textContent=message;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>{n.hidden=true;},3500);}
const ui={icon,toast,get storageKey(){return session()?.user?.id||'';}};
const actionUrl=(slug)=>{const url=new URL('./',location.href);url.searchParams.set('report',slug);return url;};
async function copyLink(report){
  if(!report.published_version)throw Error('Publie le rapport pour obtenir son lien terrain.');
  const link=actionUrl(report.slug).href;
  try{await navigator.clipboard.writeText(link);toast('Lien terrain copié.');}
  catch{const d=node('dialog','dialog-card');const l=node('label','field','Lien terrain');const input=node('input');input.readOnly=true;input.value=link;l.append(input);d.append(l,btn('Fermer',()=>d.close()));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();input.select();}
}
function go(view='reports',id){const url=new URL('./',location.href);if(view==='terrain')url.searchParams.set('report',id);else if(view!=='reports'){url.searchParams.set('view',view);if(id)url.searchParams.set('id',id);}history.pushState(null,'',url);void render();}
function drawNav(){
  nav.replaceChildren();if(!session())return;
  const email=session().user.email||'';const home=btn('Mes rapports',()=>go(),'nav-link');
  home.prepend(icon('grid',17));const profile=node('span','profile-chip');profile.title=email;const initials=(email.split('@')[0]||'').slice(0,2).toUpperCase();profile.append(node('span','avatar',initials),node('span','profile-name',email));
  const exit=btn('',async()=>{try{await logout();}catch{ /* local session already cleared */ }me=null;void render();},'nav-icon');
  exit.title='Se déconnecter';exit.setAttribute('aria-label','Se déconnecter');exit.append(icon('logout'));nav.append(home,profile,exit);
}
function login(container,initialError=''){
  const slug=new URL(location.href).searchParams.get('report');
  container.className='auth-layout';
  container.innerHTML=`<div class="welcome"><div class="welcome-grid" aria-hidden="true"></div><div class="welcome-text"><p class="eyebrow light">GLOBE TRAVEL RETAIL</p><h1>Rapports<br><em>terrain.</em></h1><p>Un espace pour vos formulaires, vos shifts et vos observations terrain.</p></div><div class="globe-art" aria-hidden="true"><i></i><i></i><i></i><i></i><span></span><span></span><span></span></div></div>
  <section class="login-side"><div class="login-inner"><div class="login-symbol" aria-hidden="true"></div><div id="login-content"></div></div></section>`;
  container.querySelector('.login-symbol').append(icon('lock',23));
  const inner=container.querySelector('#login-content');
  let email=pendingEmail(),busy=false;
  function errorMessage(e){const s=inner.querySelector('[role=alert]');s.hidden=false;s.textContent=authMessage(e);}
  function start(err=''){
    inner.innerHTML=`<h2>Connexion</h2><p class="intro-copy">Saisissez l’adresse de votre compte Supabase pour recevoir votre e-mail de connexion.</p><form><label class="field"><span>Adresse e-mail</span><input type="email" autocomplete="email" inputmode="email" placeholder="nom@entreprise.com" required></label><p class="notice error" role="alert" hidden></p><button class="btn primary full" type="submit">Recevoir mon e-mail de connexion</button></form>`;
    const form=inner.querySelector('form'),input=form.querySelector('input'),b=form.querySelector('button');input.value=email;b.prepend(icon('mail',18));
    const recovery=btn('J’ai déjà reçu un lien ou un code',()=>{
      if(busy)return;
      email=input.value.trim();sent(false);
    },'btn ghost resend');
    inner.append(recovery);
    if(slug){const context=node('p','link-context','Rapport demandé · '+slug);inner.prepend(context);}
    if(err)errorMessage(err);
    form.onsubmit=async e=>{e.preventDefault();if(busy||!form.reportValidity()) return;busy=true;b.disabled=true;email=input.value.trim();try{await sendLink(email);sent(true);}catch(ex){errorMessage(ex);}finally{busy=false;b.disabled=false;}};
  }
  function sent(justSent){
    inner.replaceChildren();
    inner.append(node('h2','',justSent?'Demande de connexion reçue':'Utiliser mon lien ou mon code'));
    if(justSent)inner.append(node('p','intro-copy','Si votre adresse est autorisée et que le service d’envoi est disponible, le code vous parviendra à '+email+'. Si vous ne le recevez pas, vérifiez vos courriers indésirables. Une limite d’envoi peut temporairement bloquer les nouveaux codes.'));
    const form=node('form');
    form.append(node('p','intro-copy','Saisissez le code du dernier e-mail reçu. Si le message contient un lien de connexion à la place, copiez ce lien avant de l’ouvrir, puis collez-le ici.'));
    const valueField=node('label','field','Lien ou code du dernier e-mail');
    const input=node('input');
    input.type='password';input.required=true;input.autocomplete='one-time-code';input.spellcheck=false;
    valueField.append(input);
    const emailField=node('label','field','Adresse e-mail ayant reçu le code');
    const emailInput=node('input');
    emailInput.type='email';emailInput.autocomplete='email';emailInput.inputMode='email';emailInput.value=email;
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
    const back=btn('Revenir à la demande d’e-mail',()=>{if(!busy)start();},'btn ghost resend');
    inner.append(form,back);input.focus();
  }
  start(initialError);
}
async function preview(report){
  const d=node('dialog','preview-dialog');d.setAttribute('aria-label','Aperçu du rapport');document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  const container=node('div','preview-shell');d.append(container);
  await renderTerrain(container,{report,preview:true,ui,api:()=>Promise.reject(Error('Aperçu uniquement.')),onExit:()=>d.close()});
}
function errorPanel(root,e){root.replaceChildren();const p=node('section','admin-panel');p.append(node('h2','','Impossible d’ouvrir cette page'),node('p','notice error',e.message),btn('Réessayer',()=>render()),btn('Mes rapports',()=>go(),'btn ghost'));root.append(p);}
async function memberReports(root){
  const rows=await api('reports');if(!root.isConnected)return;
  root.replaceChildren(node('p','eyebrow','Espace ambassadeur'),node('h1','','Mes rapports'));
  if(!rows.length){root.append(node('p','empty-state','Aucun rapport attribué à ce compte. Le responsable de l’opération peut t’accorder l’accès.'));return;}
  const grid=node('div','report-grid');for(const r of rows){const c=node('article','admin-panel');c.append(icon('clipboard-list',25),node('h2','',r.title),btn('Ouvrir le rapport',()=>go('terrain',r.slug),'btn primary'));grid.append(c);}root.append(grid);
}
async function render(){
  const ix=++renderIndex;drawNav();const area=node('div','workspace');main.replaceChildren(area);
  if(!session()){me=null;login(area);return;}
  area.append(node('p','waiting','Ouverture de l’espace…'));
  try {
    me=await api('me');if(ix!==renderIndex)return;drawNav();
    const url=new URL(location.href), slug=url.searchParams.get('report');const view=url.searchParams.get('view')||'reports', id=url.searchParams.get('id');
    if(slug){const report=await api('report',{slug});if(ix!==renderIndex)return;area.replaceChildren();document.title=report.title+' · Field Report';await renderTerrain(area,{api,report,preview:false,onExit:()=>go(),ui});}
    else if(me.admin){document.title='Mes rapports · Field Report';await renderAdmin(area,{api,view,id,ui,onNavigate:go,preview,openAccess:r=>go('access',r.id),copyLink});}
    else{document.title='Mes rapports · Field Report';await memberReports(area);}
  }catch(e){if(ix===renderIndex)errorPanel(area,e);}
  if(ix===renderIndex)window.scrollTo(0,0);
}
window.addEventListener('popstate',()=>render());
window.addEventListener('field:signout',()=>{me=null;void render();});
document.getElementById('home').onclick=e=>{e.preventDefault();go();};
try {
  const callback=await consumeCallback((current,incoming)=>window.confirm('Cet onglet utilise le compte '+current+'. Ouvrir la session du compte '+incoming+' ?'));
  const route=new URL(location.href).searchParams;
  if(callback==='authenticated'&&!route.has('report')&&!route.has('view')){
    try{const slug=sessionStorage.getItem('field-report.after-login');if(slug)history.replaceState(null,'',actionUrl(slug));}catch{/* optional routing hint */}
  }
  if(session())try{sessionStorage.removeItem('field-report.after-login');}catch{/* session storage unavailable */}
  await render();
}catch(e){
  if(session()){await render();toast(authMessage(e));}
  else{main.replaceChildren();const area=node('div');main.append(area);login(area,e);}
}
