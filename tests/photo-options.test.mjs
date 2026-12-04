import test from 'node:test';
import assert from 'node:assert/strict';
import {displayName,catalogueOptions} from '../docs/photos.js';
import {searchText} from '../docs/photo-select-search.js';
test('catalogue names clean whitespace and casing while preserving acronyms and store codes',()=>{
 assert.equal(displayName('  GLOBE   TRAVEL RETAIL FR '),'Globe Travel Retail FR');
 assert.equal(displayName(' PACO  RABANNE '),'Paco Rabanne');
 assert.equal(displayName('LSM8'),'LSM8');assert.equal(displayName('YSL'),'YSL');assert.equal(displayName('iPhone'),'iPhone');
 assert.equal(displayName('  JANE   DOE ','promoter'),'Jane Doe');
});
test('dropdown search ignores accents, case and outer whitespace',()=>{
 assert.equal(searchText('  ÉLÈNE NÔRD  '),'elene nord');
});
test('repeated IDs are removed and genuinely different records with the same name remain distinguishable',()=>{
 const options=catalogueOptions([{id:2,label:'JANE DOE'},{id:2,label:'JANE DOE'},{id:1,label:' jane   doe '},{id:3,label:'Alma'}],'promoter');
 assert.deepEqual(options.map(o=>[o.id,o.label]),[[3,'Alma'],[1,'Jane Doe · #1'],[2,'Jane Doe · #2']]);
});

import {photoSectorOptions,photoStoreOptions} from '../docs/photos.js';
test('Imperial sees Division A across agencies; other brands follow promoter membership',()=>{
 const catalog={promoters:[{id:1,agency_id:18},{id:1,agency_id:19}],sectors:[{id:1,agency_id:18,division_id:1},{id:2,agency_id:20,division_id:1},{id:3,agency_id:19,division_id:null},{id:4,agency_id:20,division_id:null}],imperial_sectors:[{id:1,agency_id:18,division_id:1},{id:2,agency_id:20,division_id:1}],imperial_stores:[{id:10,sector_id:1,agency_id:18,outlet_id:100},{id:11,sector_id:1,agency_id:18,outlet_id:null},{id:12,sector_id:2,agency_id:20,outlet_id:200}],stores:[{id:13,sector_id:1,agency_id:18}]};
 assert.deepEqual(photoSectorOptions(catalog,'1','787').map(r=>r.id),[1,2]);
 assert.deepEqual(photoSectorOptions(catalog,'1','574').map(r=>r.id),[1,3]);
 assert.deepEqual(photoSectorOptions(catalog,'','787'),[]);
 assert.deepEqual(photoSectorOptions(catalog,'1',''),[]);
 assert.deepEqual(photoStoreOptions(catalog,'1','787','1').map(r=>r.id),[10]);
 assert.deepEqual(photoStoreOptions(catalog,'1','787','2').map(r=>r.id),[12]);
 assert.deepEqual(photoStoreOptions(catalog,'1','787','3'),[]);
 assert.deepEqual(photoStoreOptions(catalog,'1','574','1').map(r=>r.id),[13]);
});
