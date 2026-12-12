import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {value,format,rank,filterRows,move,state,round,pairCsv,change} from '../web/airport-traffic/model.mjs';

const rows=[
  {id:'1',name:'Québec, East',values:[[100,95,5],[0,0,0]],vectors:['v1','v2','v3']},
  {id:'2',name:'Bravo',values:[[100,5,95],[10,10,null]],vectors:['v4','v5','v6']},
  {id:'7',name:'More',values:[[40,0,40],[null,null,null]],vectors:['v7','v8','v9']},
];
const data={months:['2023-01','2023-02'],airports:rows,source:'https://example.test/',checked_at:'2023-02-01'};
test('share distinguishes missing local counts, zero denominator and zero counts',()=>{
  assert.equal(value(rows[2],0,'share'),100);
  assert.equal(value(rows[0],1,'share'),null);
  assert.equal(value(rows[1],1,'local'),null);
  assert.equal(value(rows[1],1,'share'),null);
  assert.equal(value(rows[0],1,'itinerant'),0);
  assert.equal(value(rows[1],-2,'share'),null);
  assert.equal(change(8,4,'share'),'+4.0 percentage points');
  assert.equal(change(12,null,'total'),null);
});
test('ties, zero values, search without accents, and months with missing data',()=>{
  const sorted=rank(rows,0,'total');
  assert.deepEqual(sorted.map(r=>r.position),[1,1,3]);
  assert.equal(filterRows(sorted,'east quebec')[0].position,1);
  assert.equal(rank(rows,1,'total').length,2);
  assert.equal(rank(rows,1,'share').length,0);
  assert.equal(rank(rows,0,'share')[0].airport.id,'7');
});
test('unknown input falls back while arbitrary non-example airport IDs work',()=>{
  const settings=state(data,new URLSearchParams('a=7&b=7&month=2023-01&metric=__proto__'),{a:'1',b:'2',metric:'total'});
  assert.deepEqual(settings,{a:'7',b:'2',i:0,metric:'total'});
  move(settings,'a','2');
  assert.deepEqual(settings,{a:'2',b:'7',i:0,metric:'total'});
});
test('quiz never returns a tie, export covers requested pair with source vectors',()=>{
  const top=rank(rows,0,'total');
  assert.equal(round(top.slice(0,2)).length,0);
  assert.equal(round(top,()=>0)[1].n,40);
  const csv=pairCsv(data,rows[0],rows[1]);
  assert.equal(csv.trim().split('\r\n').length,5);
  assert.match(csv,/"Québec, East"/);
  assert.match(csv,/"v4","v5","v6"/);
  assert.match(csv,/"10","10","",""/);
});
test('published series, source month and linked examples agree',()=>{
  const read=file=>JSON.parse(readFileSync(new URL('../web/airport-traffic/'+file,import.meta.url)));
  const out=read('data/traffic.json'), status=read('data/status.json');
  const codes=new Set(out.airports.map(a=>a.id));
  assert.equal(codes.size,status.airports);
  assert.equal(out.months.at(-1),status.latest);
  assert.equal(out.checked_at,status.checked_at);
  for(const ex of read('config.json').examples){
    assert.ok(codes.has(ex.a)&&codes.has(ex.b));
    assert.notEqual(ex.a,ex.b);
  }
  const month=out.months.indexOf('2026-09'), airport=out.airports.find(x=>x.id==='5100');
  assert.equal(format(value(airport,month,'share'),'share'),'43.4%');
});
