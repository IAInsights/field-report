import {SUPABASE_URL, PUBLISHABLE_KEY} from './config.js';

const storageKey = 'globe.field-report.auth.v1';
const expectedPath = new URL('./', location.href).pathname;
let authSession = null;
let refreshing = null;
try { authSession = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* storage unavailable */ }

function storeSession(data) {
  if (!data?.access_token || !data?.refresh_token || !data?.user?.id) throw Error('La connexion est incomplète. Demande un nouveau lien.');
  authSession = {access_token:data.access_token, refresh_token:data.refresh_token, expires_at:data.expires_at || Math.floor(Date.now()/1000) + Number(data.expires_in || 3600), user:{id:data.user.id,email:data.user.email}};
  try { sessionStorage.setItem(storageKey, JSON.stringify(authSession)); } catch { /* use the in-memory session */ }
}
export function session() { return authSession; }
function clearSession() { authSession=null; try {sessionStorage.removeItem(storageKey);} catch { /* unavailable */ } }
export async function request(path, body, bearer, method = 'POST') {
  let response;
  try {
    response = await fetch(SUPABASE_URL+path,{method,headers:{apikey:PUBLISHABLE_KEY,'Content-Type':'application/json',...(bearer ? {Authorization:'Bearer '+bearer}: {})},body: body === undefined ? undefined : JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer'});
  } catch {throw Error('Connexion au serveur interrompue. Vérifie le réseau puis réessaie.');}
  let data; try { data = await response.json(); } catch { data = null; }
  if(!response.ok) {
    const msg=data?.message || data?.msg || data?.error_description || data?.error;
    const error=new Error(typeof msg==='string' ? msg : 'Le serveur ne peut pas traiter cette demande.');
    error.status=response.status;error.code=data?.code||data?.error_code;throw error;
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
export async function api(action,input={}) {
  if(!authSession || authSession.expires_at*1000<Date.now()+60000)await refresh();
  const body={p_action:action,p_input:input};
  try {return await request('/rest/v1/rpc/field_api',body,authSession.access_token);}
  catch(error) { if(error.status!==401 || !authSession)throw error; await refresh();return request('/rest/v1/rpc/field_api',body,authSession.access_token); }
}
export async function logout() {
  if(authSession)try {await request('/auth/v1/logout?scope=local',undefined,authSession.access_token);}finally{clearSession();}
}
export async function sendLink(email) {
  const path=location.origin+expectedPath;
  const slug=new URL(location.href).searchParams.get('report');
  if(slug && /^[a-z0-9-]+$/.test(slug)) try {sessionStorage.setItem('field-report.after-login',slug);} catch { /* use original tab */ }
  await request('/functions/v1/field-report-login',{email,report:slug||undefined,redirect_to:path});
}
export async function signInFromInput(value, email) {
  const token=value.trim();let body;
  if (/^[0-9]{6,10}$/.test(token)) body={email,token,type:'email'};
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
export async function consumeCallback() {
  const params=new URLSearchParams(location.hash.slice(1));
  if(!params.has('access_token')&&!params.has('error')&&!params.has('error_description'))return;
  const token=params.get('access_token'); const rt=params.get('refresh_token');
  history.replaceState(null,'',location.pathname+location.search);
  if(!token||!rt)throw Error('Ce lien de connexion a expiré. Tu peux en demander un nouveau.');
  const user=await request('/auth/v1/user',undefined,token,'GET');
  storeSession({user,access_token:token,refresh_token:rt,expires_in:Number(params.get('expires_in'))||3600});
}
