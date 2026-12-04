// Run with PLAYWRIGHT_MODULE pointing to an installed playwright entry if needed.
// All Supabase calls are intercepted; only synthetic one-pixel files are selected.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../docs/',import.meta.url));
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,locale:'fr-FR'});
 await context.addInitScript(()=>sessionStorage.setItem('globe.field-report.auth.v1',JSON.stringify({
  access_token:'fake-token',refresh_token:'fake-refresh',expires_at:Math.floor(Date.now()/1000)+3600,
  user:{id:'11111111-1111-4111-8111-111111111111',email:'fictif@example.invalid'}
 })));
 const page=await context.newPage(),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 let attempts=0,releaseUpload;
 const heldUpload=new Promise(resolve=>{releaseUpload=resolve;});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  // Serve local assets from memory too; this test requires no network access.
  if(url.hostname==='field-report.test'){
   const file=path.join(root,url.pathname.replace(/^\//,'')||'index.html');
   assert.ok(file.startsWith(root));
   return route.fulfill({body:await readFile(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'});
  }
  external.push(url.pathname);
  if(url.pathname==='/rest/v1/rpc/field_api')return route.fulfill({json:{admin:false,email:'fictif@example.invalid'}});
  if(url.pathname==='/rest/v1/rpc/field_photo_context')return route.fulfill({json:{
   agencies:[{id:5,label:' AGENCE  FR '},{id:6,label:'Autre agence'}],
   sectors:[{id:11,label:'NORD',agency_id:5},{id:13,label:'OUEST',agency_id:5},{id:12,label:'SUD',agency_id:6}],
   stores:[{id:32465,label:'Boutique fictive',agency_id:5,sector_id:11},{id:90,label:'Ouest',agency_id:5,sector_id:13},{id:89,label:'Autre boutique',agency_id:6,sector_id:12},{id:91,label:'Sans affectation',agency_id:5,sector_id:11}],
   promoters:[{id:99,label:' JANE  DOE ',agency_id:5,sector_id:11,store_id:32465},{id:99,label:' JANE  DOE ',agency_id:5,sector_id:11,store_id:32465},
     {id:98,label:'JANE DOE',agency_id:5,sector_id:11,store_id:32465},{id:101,label:'OUEST PERSONNE',agency_id:5,sector_id:13,store_id:90},{id:100,label:'AUTRE PERSONNE',agency_id:6,sector_id:12,store_id:89}],
   brands:[{id:574,label:'MARQUE FICTIVE'}]
  }});
  if(url.pathname==='/functions/v1/field-report-photos'){
   attempts++;
   assert.match(route.request().headers()['content-type'],/multipart\/form-data/);
   const body=route.request().postDataBuffer().toString();
   assert.match(body,/2026-11-30/);assert.ok(!body.includes('session_id'));assert.ok(!body.includes('report_id'));
   assert.match(body,/"label":"Competiton"/);
   assert.match(body,/"agency_id":5/);assert.match(body,/"sector_id":11/);assert.match(body,/"promoter_id":99/);assert.match(body,/Commentaires test/);
   if(attempts===1)await heldUpload;
   return attempts===1?route.fulfill({status:502,json:{message:'Échec simulé. Réessaie le même envoi.'}}):route.fulfill({json:{pictures:[{id:1}]}});
  }
  throw Error('Unexpected external request '+url.pathname);
 });
 await page.goto('https://field-report.test/?view=photos');
 assert.equal(await page.getByLabel('Rapport et journée').count(),0);
 await page.getByLabel('Date',{exact:true}).fill('2026-11-30');
 assert.equal(await page.getByLabel('Secteur',{exact:true}).isEnabled(),false);
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).isEnabled(),false);
 await page.getByLabel('Agence',{exact:true}).selectOption('5');
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).isEnabled(),true);
 assert.deepEqual(await page.getByLabel('Promoteur',{exact:true}).locator('option').allTextContents(),['Choisir un promoteur','Jane Doe · #98','Jane Doe · #99','Ouest Personne']);
 await page.getByLabel('Promoteur',{exact:true}).selectOption('99');
 assert.deepEqual(await page.getByLabel('Secteur',{exact:true}).locator('option').allTextContents(),['Choisir un secteur','Nord','Ouest']);
 await page.getByLabel('Secteur',{exact:true}).selectOption('11');
 await page.getByLabel('Boutique',{exact:true}).selectOption('32465');
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).evaluate(el=>el.value),'99');
 await page.getByLabel('Promoteur',{exact:true}).selectOption('99');
 await page.getByLabel('Marque',{exact:true}).selectOption('574');
 await page.getByLabel('Commentaires',{exact:true}).fill('Commentaires test\nDeuxième ligne');
 assert.equal(await page.getByLabel('Prendre une photo',{exact:true}).count(),0);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jmZkAAAAASUVORK5CYII=','base64');
 const file={name:'rayon-fictif.png',mimeType:'image/png',buffer:png};
 await page.getByLabel('Choisir des photos').setInputFiles(Array.from({length:6},()=>file));
 await page.getByRole('status').filter({hasText:'cinq photos'}).waitFor();
 assert.equal(await page.locator('.photo-card').count(),0);
 await page.getByLabel('Choisir des photos').setInputFiles(file);
 assert.equal(await page.getByLabel('Légende',{exact:true}).evaluate(el=>el.value),'Stand');
 assert.deepEqual(await page.getByLabel('Légende',{exact:true}).locator('option').allTextContents(),['Stand','Promoter','Competiton','Backwall','Gondola','Other']);
 await page.getByLabel('Légende',{exact:true}).selectOption('Competiton');
 for(const [label,query] of [['Agence','agence fr'],['Secteur','nôrd'],['Boutique','fictive'],['Promoteur','jane'],['Marque','marque'],['Légende','compét']]){
  const search=page.getByRole('searchbox',{name:'Rechercher — '+label,exact:true});
  await search.fill(query);
  assert.ok(await page.getByLabel(label,{exact:true}).locator('option').count()>0);
  if(label==='Légende')await search.press('Enter');
  await search.press('Escape');
 }
 await page.getByRole('searchbox',{name:'Rechercher — Promoteur',exact:true}).fill('jane');
 assert.deepEqual(await page.getByLabel('Promoteur',{exact:true}).locator('option').allTextContents(),['Choisir un promoteur','Jane Doe · #98','Jane Doe · #99']);
 await page.getByRole('searchbox',{name:'Rechercher — Promoteur',exact:true}).press('Escape');
 await page.getByRole('searchbox',{name:'Rechercher — Marque',exact:true}).fill('aucune-marque');
 await page.getByRole('status').filter({hasText:'Aucun résultat'}).waitFor();
 assert.equal(await page.getByLabel('Marque',{exact:true}).evaluate(el=>el.value),'574');
 await page.getByRole('searchbox',{name:'Rechercher — Marque',exact:true}).press('Escape');
 assert.equal(await page.locator('.photo-search-select').count(),6);
 assert.equal(attempts,0);
 assert.ok(await page.getByLabel('Commentaires',{exact:true}).evaluate(el=>!!(document.querySelector('.photo-list').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)));
 // Parents clear only dependent choices: keep the brand, photos and comments.
 await page.getByLabel('Agence',{exact:true}).selectOption('6');
 assert.equal(await page.getByLabel('Secteur',{exact:true}).evaluate(el=>el.value),'');
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).evaluate(el=>el.value),'');
 assert.equal(await page.getByLabel('Marque',{exact:true}).evaluate(el=>el.value),'574');
 assert.equal(await page.locator('.photo-card').count(),1);
 assert.equal(await page.getByLabel('Commentaires',{exact:true}).evaluate(el=>el.value),'Commentaires test\nDeuxième ligne');
 await page.getByLabel('Agence',{exact:true}).selectOption('5');
 await page.getByLabel('Promoteur',{exact:true}).selectOption('99');
 await page.getByLabel('Secteur',{exact:true}).selectOption('13');
 await page.getByLabel('Boutique',{exact:true}).selectOption('90');
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).evaluate(el=>el.value),'99');
 assert.deepEqual(await page.getByLabel('Promoteur',{exact:true}).locator('option').allTextContents(),['Choisir un promoteur','Jane Doe · #98','Jane Doe · #99','Ouest Personne']);
 await page.getByLabel('Secteur',{exact:true}).selectOption('11');
 await page.getByLabel('Boutique',{exact:true}).selectOption('91');
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).isEnabled(),true);
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).evaluate(el=>el.value),'99');
 await page.getByLabel('Boutique',{exact:true}).selectOption('32465');
 await page.getByLabel('Promoteur',{exact:true}).selectOption('99');
 assert.equal(await page.locator('.photo-card img').evaluate(img=>new Promise(resolve=>img.complete?resolve(img.naturalWidth):img.onload=()=>resolve(img.naturalWidth))),1);
 const output=process.env.PHOTO_SCREENSHOT_DIR;
 if(output)await mkdir(output,{recursive:true});
 for(const width of [320,390,768]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);
  assert.ok(await page.getByRole('button',{name:'Ajouter des photos',exact:true}).isVisible(),`photo navigation hidden at ${width}`);
  assert.ok((await page.getByRole('button',{name:'Enregistrer les photos',exact:true}).boundingBox()).height>=44);
  if(output){await page.getByRole('heading',{name:'Ajouter des photos'}).click();await page.screenshot({path:path.join(output,`photos-${width}.png`),fullPage:true});}
 }
 await page.getByRole('button',{name:'Enregistrer les photos',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('fieldset')?.disabled);
 // Browser history may redraw the same module while a transfer is pending.
 await page.evaluate(()=>window.dispatchEvent(new PopStateEvent('popstate')));
 await page.getByLabel('Légende',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('Promoteur',{exact:true}).evaluate(el=>el.value),'99');
 assert.equal(await page.getByLabel('Commentaires',{exact:true}).evaluate(el=>el.value),'Commentaires test\nDeuxième ligne');
 releaseUpload();
 await page.getByRole('button',{name:'Réessayer le même envoi'}).waitFor();
 assert.equal(await page.getByLabel('Légende',{exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Réessayer le même envoi'}).click();
 await page.getByRole('status').filter({hasText:'Photos enregistrées'}).waitFor();
 assert.equal(attempts,2);assert.equal(await page.locator('.photo-card').count(),0);assert.deepEqual(errors,[]);
 console.log('Mobile: 320/390/768 px, CSP preview, file limits, accessible labels, 44px controls, failure/retry/success: OK');
 console.log('All '+external.length+' simulated remote requests intercepted; no production upload.');
}finally{await browser?.close();}
