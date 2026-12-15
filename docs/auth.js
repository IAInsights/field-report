import {SUPABASE_URL, PUBLISHABLE_KEY} from './config.js';

const storageKey = 'globe.field-report.auth.v1';
const pendingEmailKey = 'globe.field-report.pending-email.v1';
let authSession = null;
let refreshing = null;
try { authSession = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* storage unavailable */ }

export function pendingEmail() {
  try { return sessionStorage.getItem(pendingEmailKey) || ''; } catch { return ''; }
}
function clearPendingEmail() {
  try { sessionStorage.removeItem(pendingEmailKey); } catch { /* memory-only browser */ }
}

function storeSession(data) {
  if (!data?.access_token || !data?.refresh_token || !data?.user?.id) throw Error('Le service a renvoyé une session incomplète. Réessaie dans quelques instants.');
  authSession = {access_token:data.access_token, refresh_token:data.refresh_token, expires_at:data.expires_at || Math.floor(Date.now()/1000) + Number(data.expires_in || 3600), user:{id:data.user.id,email:data.user.email}};
  clearPendingEmail();
  try { sessionStorage.setItem(storageKey, JSON.stringify(authSession)); } catch { /* use the in-memory session */ }
}
export function session() { return authSession; }
function clearSession() { authSession=null; try {sessionStorage.removeItem(storageKey);} catch { /* unavailable */ } }
export async function request(path, body, bearer, method = 'POST') {
  let response;
  try {
    response = await fetch(SUPABASE_URL+path,{method,headers:{apikey:PUBLISHABLE_KEY,'Content-Type':'application/json',...(bearer ? {Authorization:'Bearer '+bearer}: {})},body: body === undefined ? undefined : JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',redirect:'error'});
  } catch {throw Error('Connexion au serveur interrompue. Vérifie le réseau puis réessaie.');}
  let data; try { data = await response.json(); } catch { data = null; }
  if(!response.ok) {
    const msg=data?.message || data?.msg || data?.error_description || data?.error;
    const error=new Error(typeof msg==='string' ? msg : 'Le serveur ne peut pas traiter cette demande.');
    error.status=response.status;error.code=data?.error_code||data?.code;throw error;
  }
  return data;
}
async function refresh() {
  if(!authSession) {const error=Error('Reconnecte-toi pour continuer.');error.status=401;throw error;}
  if(!refreshing) {
    refreshing=request('/auth/v1/token?grant_type=refresh_token',{refresh_token:authSession.refresh_token})
      .then(data=>{if(authSession)storeSession(data);})
      .catch(error=>{if([400,401,403].includes(error.status)){clearSession();window.dispatchEvent(new Event('field:signout'));}throw error;})
      .finally(()=>{refreshing=null;});
  }
  await refreshing;
}
async function authenticatedRequest(path,body) {
  if(!authSession || authSession.expires_at*1000<Date.now()+60000)await refresh();
  try {return await request(path,body,authSession.access_token);}
  catch(error) { if(error.status!==401 || !authSession)throw error; await refresh();return request(path,body,authSession.access_token); }
}
const authenticatedRpc=(name,body)=>authenticatedRequest('/rest/v1/rpc/'+name,body);
export const api=(action,input={})=>authenticatedRpc('field_api',{p_action:action,p_input:input});
export const manageResults=(action,id=null,input={})=>authenticatedRpc('field_report_results',{p_action:action,p_report_id:id,p_input:input});
export const testPlanningSql=()=>authenticatedRequest('/functions/v1/field-report-sql-preflight',{action:'test'});
export const planningSync=(action='status')=>authenticatedRequest('/rest/v1/rpc/field_planning_sync',{p_action:action});
export const sharedResults=token=>request('/rest/v1/rpc/field_shared_report',{p_token:token});
export const photoContext=()=>authenticatedRequest('/rest/v1/rpc/field_photo_context',{});
export const zurichProfile=(campaign=null)=>authenticatedRpc('zurich_field_profile',{p_campaign:campaign});
export const zurichRequest=(path,body)=>body instanceof FormData ? sendPhotos(body,'zurich-visit-photos') : authenticatedRequest(path,body);
export const uploadPhotos=form=>sendPhotos(form,'field-report-photos');
async function sendPhotos(form,endpoint) {
  if(!authSession || authSession.expires_at*1000<Date.now()+60000)await refresh();
  const send=async()=>{
    const response=await fetch(SUPABASE_URL+'/functions/v1/'+endpoint,{
      method:'POST',headers:{apikey:PUBLISHABLE_KEY,Authorization:'Bearer '+authSession.access_token},
      body:form,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(180000)
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok){const error=Error(data?.message||'Envoi interrompu. Garde cet onglet ouvert et réessaie.');error.status=response.status;throw error;}
    return data;
  };
  try{return await send();}catch(error){if(error.status!==401||!authSession)throw error;await refresh();return send();}
}
export async function logout() {
  try {if(authSession)await request('/auth/v1/logout?scope=local',undefined,authSession.access_token);}finally{clearSession();clearPendingEmail();}
}
export async function signInWithPassword(email, password) {
  if(location.protocol!=='https:' || new URL(SUPABASE_URL).protocol!=='https:') throw Error('Ouvre Field Report en HTTPS pour te connecter.');
  try {
    const data=await request('/auth/v1/token?grant_type=password',{email:email.trim().toLowerCase(),password});
    storeSession(data);
    try {sessionStorage.removeItem('field-report.after-login');} catch { /* legacy email routing hint */ }
  } catch(error) {
    if(error.status===429 || error.status>=500)throw error;
    if([400,401,403,422].includes(error.status))throw Error('Adresse e-mail ou mot de passe incorrect.');
    throw error;
  }
}
export async function signInFromInput(value, email) {
  const token=value.trim();let body;
  if (/^[0-9]{6,10}$/.test(token)) {
    email=String(email||'').trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Saisis l’adresse e-mail qui a reçu ce code.');
    body={email,token,type:'email'};
  }
  else {
    let url; try {url=new URL(token);}catch{throw Error('Colle le lien de connexion complet de ton e-mail, ou saisis le code reçu.');}
    // Outlook can wrap the original link in a Microsoft Safe Links URL.
    if (url.protocol==='https:' && /(^|\.)safelinks\.protection\.outlook\.com$/.test(url.hostname)) {
      try { url=new URL(url.searchParams.get('url')); } catch { throw Error('Le lien Outlook est incomplet. Copie le lien complet depuis ton e-mail.'); }
    }
    if(url.origin!==SUPABASE_URL || url.pathname!=='/auth/v1/verify')throw Error('Utilise le lien de connexion Supabase figurant dans ton e-mail.');
    const hash=url.searchParams.get('token_hash')||url.searchParams.get('token');
    if(!hash || hash.length>1024 || !/^[a-z0-9_=-]+$/i.test(hash))throw Error('Le lien est incomplet. Copie le lien original depuis ton e-mail.');
    const type=url.searchParams.get('type'); if(!['signup','invite','magiclink','email'].includes(type)) throw Error('Ce lien ne correspond pas à une connexion Field Report.');
    body={token_hash:hash,type};
  }
  storeSession(await request('/auth/v1/verify',body));
}
const callbackKeys=['access_token','refresh_token','error','error_code','error_description','code','token_hash','token'];
const authParameters=[...callbackKeys,'provider_token','provider_refresh_token','expires_in','expires_at','token_type','type'];

export function authMessage(error) {
  const code=error?.code;
  if(code==='otp_expired')return 'Ce lien ou ce code a expiré, a déjà été utilisé ou a été remplacé. Connecte-toi avec ton adresse e-mail et ton mot de passe.';
  if(code==='over_email_send_rate_limit'||code==='over_request_rate_limit'||error?.status===429)return 'Trop de demandes rapprochées. Patiente un instant avant de réessayer.';
  if(code==='otp_disabled')return 'La connexion par e-mail est indisponible. Contacte le responsable du site.';
  if(code==='access_denied')return 'La demande de connexion a été refusée. Tu peux réessayer avec le dernier e-mail reçu.';
  if(code==='callback_incomplete')return 'Le retour de connexion est incomplet. Tu peux utiliser ici le lien original ou le code du dernier e-mail.';
  if(code==='callback_failure')return 'Le service de connexion a signalé une erreur. Tu peux réessayer avec le dernier e-mail reçu.';
  if(error?.status===401||error?.status===403)return 'La connexion n’a pas pu être validée. Vérifie le lien ou le code du dernier e-mail reçu.';
  if(error?.status>=500)return 'Le service de connexion est momentanément indisponible. Réessaie dans quelques instants.';
  return error?.message||'La connexion n’a pas abouti. Réessaie dans quelques instants.';
}
function callbackError(code) {
  const error=new Error();error.code=code;error.message=authMessage(error);return error;
}
export async function consumeCallback(confirmSwitch) {
  const url=new URL(location.href);
  const fragment=new URLSearchParams(url.hash.slice(1));
  const fromHash=callbackKeys.some(key=>fragment.has(key));
  const fromQuery=callbackKeys.some(key=>url.searchParams.has(key));
  if(!fromHash&&!fromQuery)return 'none';
  const params=new URLSearchParams(fromHash ? fragment : url.searchParams);
  // Remove auth data from the address bar before asynchronous work; retain application routes.
  if(fromHash)url.hash='';
  if(fromQuery)for(const key of authParameters)url.searchParams.delete(key);
  history.replaceState(null,'',url.pathname+url.search+url.hash);
  const token=params.get('access_token'),rt=params.get('refresh_token');
  if(!token||!rt) {
    if(authSession)return 'retained';
    if(params.has('error')||params.has('error_code')||params.has('error_description')){
      const known=['otp_expired','otp_disabled','over_email_send_rate_limit','over_request_rate_limit','access_denied'];
      const providerCode=params.get('error_code')||params.get('error');
      throw callbackError(known.includes(providerCode)?providerCode:'callback_failure');
    }
    throw callbackError('callback_incomplete');
  }
  const user=await request('/auth/v1/user',undefined,token,'GET');
  if(authSession?.user?.id && user.id!==authSession.user.id){
    const proceed=confirmSwitch && await confirmSwitch(authSession.user.email,user.email);
    if(!proceed)return 'retained';
  }
  storeSession({user,access_token:token,refresh_token:rt,expires_in:Number(params.get('expires_in'))||3600});
  return 'authenticated';
}
