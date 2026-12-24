import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {value,format,rank,filterRows,move,state,round,pairCsv,change,yearWindows} from '../web/airport-traffic/model.mjs';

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

test('aligned years use the same cutoff, weighted shares, and never fill gaps with zeros',()=>{
  const months=['2024-01','2024-02','2025-01','2025-02','2026-01'];
  const airport={values:[[100,75,25],[300,285,15],[0,0,0],[0,0,0],[90,75,15]]};
  const other={values:[[5,5,null],[9,5,4],[3,3,0],[7,7,0],[1,1,0]]};
  const windows=yearWindows(months,[airport,other],1);
  assert.deepEqual(windows[0].values[0],{total:400,itinerant:360,local:40,share:10});
  assert.deepEqual(windows[0].values[1],{total:14,itinerant:10,local:null,share:null});
  assert.equal(windows[1].values[0].share,null);
  assert.equal(windows[1].values[1].share,0);
  assert.equal(windows[2].values[0].total,null);
  assert.equal(windows[2].end,undefined);
  assert.equal(yearWindows(months,[airport,other],0)[2].values[0].total,90);
});
test('the linked Langley and Halifax comparison reconciles to the source months',()=>{
  const out=JSON.parse(readFileSync(new URL('../web/airport-traffic/data/traffic.json',import.meta.url)));
  const pair=['5100','21'].map(id=>out.airports.find(x=>x.id===id));
  const [first]=yearWindows(out.months,pair,out.months.indexOf('2019-10'));
  assert.deepEqual(first.values.map(x=>[x.total,x.local]),[[69565,40900],[69573,5106]]);
});
test('period CSV preserves source identifiers, missing measures, and cutoff labels',()=>{
  const out=pairCsv(data,rows[0],rows[1],1);
  assert.match(out,/"2023-01","2023-02","100","95","5","5.0","v1","v2","v3"/);
  assert.match(out,/"2023-01","2023-02","110","15","","","v4","v5","v6"/);
  assert.equal(out.trim().split('\r\n').length,3);
});
