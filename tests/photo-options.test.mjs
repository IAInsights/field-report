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
