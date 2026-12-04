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
 const control=label=>page.getByRole('button',{name:label,exact:true});
 const native=label=>page.locator('select[aria-label="'+label+'"]');
 const search=label=>page.getByRole('searchbox',{name:'Search — '+label,exact:true});
 async function choose(label,value){
  const optionText=await native(label).locator('option[value="'+value+'"]').textContent();
  await control(label).click();
  await page.getByRole('option',{name:optionText,exact:true}).click();
  assert.equal(await control(label).getAttribute('aria-expanded'),'false');
 }
 await page.goto('https://field-report.test/?view=photos');
 assert.equal(await page.getByLabel('Rapport et journée').count(),0);
 await page.getByLabel('Date',{exact:true}).fill('2026-11-30');
 assert.equal(await control('Sector').isEnabled(),false);
 assert.equal(await control('Promoter').isEnabled(),false);
 assert.equal(await page.getByRole('searchbox').count(),0);
 await choose('Agency','5');
 assert.equal(await control('Promoter').isEnabled(),true);
 assert.deepEqual(await native('Promoter').locator('option').allTextContents(),['Select a promoter','Jane Doe · #98','Jane Doe · #99','Ouest Personne']);
 await choose('Promoter','99');await choose('Sector','11');await choose('Store','32465');await choose('Brand','574');
 await page.getByLabel('Comments',{exact:true}).fill('Commentaires test\nDeuxième ligne');
 assert.equal(await page.getByLabel('Prendre une photo',{exact:true}).count(),0);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jmZkAAAAASUVORK5CYII=','base64');
 const file={name:'rayon-fictif.png',mimeType:'image/png',buffer:png};
 await page.getByLabel('Choose photos').setInputFiles(Array.from({length:6},()=>file));
 await page.getByRole('status').filter({hasText:'five photos'}).waitFor();
 assert.equal(await page.locator('.photo-card').count(),0);
 await page.getByLabel('Choose photos').setInputFiles(file);
 assert.equal(await native('Caption').evaluate(el=>el.value),'Stand');
 await choose('Caption','Competiton');
 // Search exists only inside the currently open popup, for every field.
 for(const [label,query] of [['Agency','agence fr'],['Sector','nôrd'],['Store','fictive'],['Promoter','jane'],['Brand','marque'],['Caption','compét']]){
  assert.equal(await search(label).isVisible(),false);
  await control(label).click();
  assert.equal(await control(label).getAttribute('aria-expanded'),'true');
  assert.equal(await page.getByRole('searchbox').count(),1);
  await search(label).fill(query);
  assert.ok(await page.getByRole('option').count()>0);
  await search(label).press('Escape');
  assert.equal(await search(label).isVisible(),false);
  assert.equal(await control(label).getAttribute('aria-expanded'),'false');
  assert.equal(await control(label).evaluate(el=>el===document.activeElement),true);
 }
 await control('Promoter').click();await search('Promoter').fill('jane');
 assert.deepEqual(await page.getByRole('option').allTextContents(),['Jane Doe · #98','Jane Doe · #99']);
 await search('Promoter').press('ArrowDown');
 await page.getByRole('option',{name:'Jane Doe · #98',exact:true}).press('ArrowDown');
 await page.getByRole('option',{name:'Jane Doe · #99',exact:true}).press('Enter');
 assert.equal(await native('Promoter').evaluate(el=>el.value),'99');
 await control('Brand').click();await search('Brand').fill('aucune-marque');
 await page.getByRole('status').filter({hasText:'No results'}).waitFor();
 assert.equal(await page.getByRole('option').count(),0);
 assert.equal(await native('Brand').evaluate(el=>el.value),'574');
 await search('Brand').press('Escape');
 await control('Caption').click();await search('Caption').fill('compét');await search('Caption').press('Enter');
 assert.equal(await native('Caption').evaluate(el=>el.value),'Competiton');assert.equal(attempts,0);
 await control('Brand').click();await page.getByRole('heading',{name:'Add photos'}).click();
 assert.equal(await page.getByRole('searchbox').count(),0);
 // Tab leaves the popup without selecting a new value or trapping focus.
 await control('Agency').click();await search('Agency').press('Tab');
 assert.equal(await control('Agency').getAttribute('aria-expanded'),'false');
 assert.ok(await page.getByLabel('Comments',{exact:true}).evaluate(el=>!!(document.querySelector('.photo-list').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)));
 await choose('Agency','6');
 assert.equal(await native('Sector').evaluate(el=>el.value),'');assert.equal(await native('Promoter').evaluate(el=>el.value),'');
 await page.getByRole('button',{name:'Save photos',exact:true}).click();
 assert.equal(attempts,0);
 await page.getByRole('status').filter({hasText:'Select the agency, sector, store, promoter and brand.'}).waitFor();
 assert.equal(await native('Brand').evaluate(el=>el.value),'574');assert.equal(await page.locator('.photo-card').count(),1);
 assert.equal(await page.getByLabel('Comments',{exact:true}).evaluate(el=>el.value),'Commentaires test\nDeuxième ligne');
 await choose('Agency','5');await choose('Promoter','99');await choose('Sector','13');await choose('Store','90');
 assert.equal(await native('Promoter').evaluate(el=>el.value),'99');
 await choose('Sector','11');await choose('Store','91');
 assert.equal(await control('Promoter').isEnabled(),true);assert.equal(await native('Promoter').evaluate(el=>el.value),'99');
 await choose('Store','32465');
 assert.equal(await page.locator('.photo-card img').evaluate(img=>new Promise(resolve=>img.complete?resolve(img.naturalWidth):img.onload=()=>resolve(img.naturalWidth))),1);
 const output=process.env.PHOTO_SCREENSHOT_DIR;if(output)await mkdir(output,{recursive:true});
 for(const width of [320,390,768]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.getByRole('searchbox').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'closed overflow at '+width);
  assert.ok((await control('Promoter').boundingBox()).height>=44);
  if(output)await page.screenshot({path:path.join(output,'photos-'+width+'.png'),fullPage:true});
  await control('Promoter').click();await search('Promoter').fill('jane');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'popup overflow at '+width);
  assert.ok((await search('Promoter').boundingBox()).height>=44);
  if(output)await page.screenshot({path:path.join(output,'photos-popup-'+width+'.png'),fullPage:true});
  await search('Promoter').press('Escape');
 }
 await page.getByRole('button',{name:'Save photos',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('fieldset')?.disabled);
 await page.evaluate(()=>window.dispatchEvent(new PopStateEvent('popstate')));
 await control('Caption').waitFor();
 assert.equal(await native('Promoter').evaluate(el=>el.value),'99');
 assert.match(await control('Promoter').innerText(),/Jane Doe/);
 assert.equal(await page.getByLabel('Comments',{exact:true}).evaluate(el=>el.value),'Commentaires test\nDeuxième ligne');
 releaseUpload();await page.getByRole('button',{name:'Retry the same upload'}).waitFor();
 assert.equal(await control('Caption').isEnabled(),false);
 await page.getByRole('button',{name:'Retry the same upload'}).click();
 await page.getByRole('status').filter({hasText:'Photos saved'}).waitFor();
 assert.equal(attempts,2);assert.equal(await page.locator('.photo-card').count(),0);assert.deepEqual(errors,[]);
 console.log('Mobile: embedded popup search in all dropdowns, keyboard selection/Escape/Tab, outside dismissal, 320/390/768 px, draft and upload retries: OK');
 console.log('All '+external.length+' simulated remote requests intercepted; no production upload.');
}finally{await browser?.close();}
