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
test('Photo recap, pause and timed navigation',()=>{
 const el=()=>({append(n){this.link=n},prepend(n){this.image=n},replaceChildren(...c){this.children=c},focus(){}});
 const parts={},root={querySelector:k=>parts[k]??=el()};
 let now=0,back=0,tick;
 const code=src.slice(src.indexOf('let timer;'),src.indexOf("root.querySelector('#new-visit')"))+src.slice(src.indexOf('function showReceipt'),src.indexOf("visit.addEventListener('submit'"));
 const render=new Function('root','document','window','Date','setInterval','clearInterval','onHome',
 "const visit={},receipt={},photos=[{id:'xyz',preview:'blob:demo'}],host={isConnected:true},currency={format:String};"+code+";return showReceipt")(root,{createElement:el},{scrollTo(){}},class extends Date{static now(){return now}},fn=>{tick=fn},()=>{tick=null},()=>back++);
 const save=()=>render({pictures:[{label:'Shelf',url:'https://example.org/xyz.jpg'}]},{date:'2026-12-16',store_id:32465,items:[]});
 save();assert.equal(parts['#receipt-photo-list'].children[0].link.image.src,'blob:demo');
 parts['#pause'].onclick();assert.equal(tick,null);
 save();now=7999;tick();assert.equal(back,0);now=8000;tick();assert.equal(back,1);assert.equal(tick,null);
});