import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {breakdown,classify} from '../web/type-mix.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL('../web/'+name,import.meta.url)));
const samples=read('type-example.json').samples;
const directory=read('airliners.json').types;
test('unmapped codes, unknowns and guide matches stay distinct',()=>{
 const {rows,total}=breakdown([['E295',1],['C172',2],['unlisted',1],['',3]],directory);
 assert.equal(total,7);assert.equal(rows.length,4);assert.equal(rows[0].name,'Unknown type');
 assert.equal(classify('R66'),'Helicopters');
});
test('the Vancouver example counts each type in the saved denominator',()=>{
 const result=breakdown(Object.entries(samples[1].counts),directory);
 assert.equal(result.total,11);assert.equal(result.rows[0].n,5);assert.equal(result.rows[0].name,'Airliner models in the guide');
});
