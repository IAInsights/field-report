import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../docs/zurich.js',import.meta.url),'utf8');
const preview=new Function('slot','profile','return '+source.match(/const preview=([^;]+)/)[1]);
for(const [mine,day,expected] of [[true,'2026-12-13',true],[true,'2026-12-14',false],[true,'2026-12-15',false],[true,'2026-12-16',false],[true,'2026-12-17',true],[false,'2026-12-15',true]])test('Preview '+mine+' '+day,()=>assert.equal(preview({mine,day},{today:'2026-12-15'}),expected));
for(const day of ['2026-01-07','2026-12-16','2026-12-31'])test('Manager '+day,()=>assert.equal(preview({mine:false,day},{admin:true,today:'2026-12-15'}),false));
const read=new Function('products',source.slice(source.indexOf('function readItems'),source.indexOf('function showReceipt'))+';return readItems()');
function items(details,price){
 const fields={regular_price:'100',promo_price:price,promo_details:details,qty:'1'};
 return read({querySelectorAll:()=>[{dataset:{item:'254'},querySelector:key=>({value:key.includes('stock-')?'2':key.includes('promotion-')?'active':fields[key.split('"')[1]],focus(){}})}]});
}
test('Promo',()=>assert.equal(items('20% off','80')[0].promo_details,'20% off'));
test('Missing details',()=>assert.throws(()=>items('','80'),/promotion type/));
test('Price limit',()=>assert.throws(()=>items('Discount','100'),/below/));
