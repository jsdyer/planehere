import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {directory, matches, arc, distance, nearest, strips} from '../web/world-airports/model.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../web/'+p,import.meta.url)));
const rows=directory(read('world-airports/directory.json'));
const at=code=>rows.find(x=>x.iata===code);
test('finds Glasgow and Edinburgh, countries and airports outside the examples',()=>{
  assert.equal(matches(rows,'Edinburg')[0].iata,'EDI');
  assert.equal(matches(rows,'glasgow')[0].iata,'GLA');
  assert.equal(matches(rows,'YVR')[0].iata,'YVR');
  assert.equal(matches(rows,'CYVR')[0].iata,'YVR');
  assert.ok(matches(rows,'Scotland').some(x=>x.iata==='INV'));
  assert.ok(matches(rows,'Brazil').some(x=>x.iata==='GIG'));
  assert.ok(!matches(rows,'Scotland','GLA').some(x=>x.iata==='GLA'));
  for(const codes of read('airport-traffic/config.json').worldExamples)assert.ok(codes.every(at));
});
test('a spherical arc wraps at the date line and handles antipodes',()=>{
  assert.ok(Math.abs(distance(at('YVR'),at('GLA'))-7032)<5);
  assert.equal(distance(at('YVR'),at('YVR')),0);
  assert.equal((arc(at('YVR'),at('HND')).match(/M/g)||[]).length,2);
  assert.ok(!arc({latitude:0,longitude:0},{latitude:0,longitude:180}).includes('NaN'));
  assert.ok(!['YVR','GLA'].includes(nearest(at('YVR'),rows,at('GLA')).best.iata));
});
test('runways must be for the requested airport and have a measured length',()=>{
  const data={airport:{iata:'YVR',runways:[{lengthM:1600},{lengthM:0},{},{lengthM:3200}]}};
  assert.deepEqual(strips(data,'GLA'),[]);
  assert.deepEqual(strips(data,'YVR').map(r=>r.lengthM),[3200,1600]);
});
