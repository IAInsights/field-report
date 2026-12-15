import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const src=readFileSync(new URL('../docs/zurich.js',import.meta.url),'utf8');
const html=JSON.parse(src.split('root.innerHTML=')[1].split('\n')[0].slice(0,-1));
test('CSS and control references',()=>{
 assert(!html.includes('<style>'));
 assert(html.includes('zurich.css'));
 for(const [,id] of src.matchAll(/root\.querySelector\('#([\w-]+)'\)/g))assert(html.includes('id="'+id+'"'),id);
});
test('Recap is local until explicit confirmation',()=>{
 const review=src.slice(src.indexOf("visit.addEventListener('submit'"),src.indexOf('send.onclick='));
 assert(!review.includes('await post('));
 assert(review.includes('showReceipt('));
 assert(!src.includes('setInterval('));
 assert(html.includes('Validate &amp; send report'));
 assert(src.includes('thumb.src=photo.preview'));
});
for(const preview of [true,false])for(const withPhoto of [false,true])test('Confirm once, preview='+preview+', photo='+withPhoto,async()=>{
 const code=src.slice(src.indexOf('send.onclick='),src.indexOf("root.querySelector('#assignment').textContent"));
 const send={},calls=[],saved=[];
 const draft={payload:{date:'2026-12-16'},manifest:withPhoto?[{id:'1'}]:[],selectedPhotos:withPhoto?[{id:'1',file:new Blob(['demo'])}]:[]};
 new Function('preview','pending','send','post','showReceipt','let busy=false,retry;const edit={},sendStatus={},showStatus=()=>{};'+code)(preview,draft,send,async path=>{calls.push(path);return {report_id:1}},s=>saved.push(s));
 await Promise.all([send.onclick(),send.onclick()]);
 await send.onclick();
 assert.equal(calls.length,preview?0:1);
 assert.equal(saved.length,preview?0:1);
 if(!preview)assert.equal(calls[0],withPhoto?'/functions/v1/zurich-visit-photos':'/rest/v1/rpc/submit_zurich_store_visit');
});
