import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {planehereApiHandle,planehereQuery,planehereNormalize} from '../services/gateway.js';
function database(){
 const sql=new DatabaseSync(':memory:');
 const DB={sql,prepare(query){const prepared=sql.prepare(query);let args=[];return {bind(...values){args=values;return this;},async run(){return prepared.run(...args);},async first(column){const row=prepared.get(...args);return row?(column?row[column]:row):null;}};},async batch(statements){return Promise.all(statements.map(s=>s.run()));}};
 return DB;
}
function body(){return {msg:'No error',now:Date.now(),ac:[{hex:'c06193',flight:' TEST123 ',r:'C-TEST',t:'E295',lat:44.7,lon:-63.6,seen_pos:5,alt_baro:12000,gs:250,track:90,type:'adsb_icao'}]};}
const req=(q='lat=44.65&lon=-63.58&radius=25',extra={})=>new Request('https://service.test/api/planehere/nearby?'+q,extra);
const run=(env,fetcher,r=req())=>planehereApiHandle(r,env,{}, {fetcher});
test('request validates unknown/duplicate/nonfinite parameters and canonicalizes centres',()=>{for(const q of ['lat=0&lon=0&x=1','lat=0&lat=1&lon=0','lat=Infinity&lon=0','lat=0&lon=181','lat=0&lon=0&radius=75'])assert.throws(()=>planehereQuery(new URL(req(q).url)));const p=planehereQuery(new URL(req().url));assert.deepEqual(p.centre,{lat:44.7,lon:-63.6});});
test('normalizes actual source time, removes malformed/no-position records and rejects stale source',()=>{const raw=body();raw.ac.push({...raw.ac[0]},{hex:'abc123',lat:0,lon:0},{hex:'111111',lat:200,lon:0,seen_pos:0});const d=planehereNormalize(raw);assert.equal(d.aircraft.length,1);assert.equal(d.aircraft[0].callsign,'TEST123');assert.equal(Date.parse(d.aircraft[0].position_at),raw.now-5000);assert.throws(()=>planehereNormalize({...raw,now:Date.now()-1000000}),/15 minutes/);assert.throws(()=>planehereNormalize({...raw,now:Date.now()+600000}),/time/);});
test('anonymous fetch works without key, caches across requests and does not send exact visitor coords',async()=>{const DB=database();let calls=0;const fetcher=async(u,opt)=>{calls++;assert.equal(u,'https://api.adsb.lol/v2/point/44.7/-63.6/60');assert.equal(opt.headers['x-api-key'],undefined);return Response.json(body());};const a=await run({DB},fetcher);assert.equal(a.status,undefined);assert.equal(a.body.data.access_mode,'anonymous');const b=await run({DB},fetcher,req('lat=44.69&lon=-63.61&radius=50'));assert.equal(calls,1);assert.equal(a.body.fetched_at,b.body.fetched_at);DB.sql.close();});
test('key expiry retries once anonymously, both attempts consume budget and key is rested',async()=>{const DB=database();let calls=0;const fetcher=async(u,opt)=>{calls++;return opt.headers['x-api-key']?new Response('',{status:401}):Response.json(body());};const r=await run({DB,ADSBLOL_API_KEY:'private-test',PLANEHERE_AUTH_MODE:'auto'},fetcher);assert.equal(r.body.data.access_mode,'anonymous');assert.equal(calls,2);assert.equal(DB.sql.prepare("SELECT hits FROM gateway_budget WHERE id LIKE 'planehere:total:%'").get().hits,2);const next=await run({DB,ADSBLOL_API_KEY:'private-test',PLANEHERE_AUTH_MODE:'auto'},async(u,opt)=>{assert.equal(opt.headers['x-api-key'],undefined);return Response.json(body());},req('lat=0&lon=0'));assert.ok(next.body.data);DB.sql.close();});
test('upstream 429 never retries anonymously and cooldown is shared across regions',async()=>{const DB=database();let calls=0;const fetcher=async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'120'}});};const a=await run({DB,ADSBLOL_API_KEY:'private-test',PLANEHERE_AUTH_MODE:'auto'},fetcher);assert.equal(a.status,429);assert.equal(a.headers['Retry-After'],'120');const b=await run({DB},fetcher,req('lat=0&lon=0'));assert.equal(b.status,429);assert.equal(calls,1);DB.sql.close();});
test('atomic daily allowance prevents further upstream requests',async()=>{const DB=database();let calls=0;const fetcher=async()=>{calls++;return Response.json(body());};await run({DB,PLANEHERE_DAILY_LIMIT:'1'},fetcher);const r=await run({DB,PLANEHERE_DAILY_LIMIT:'1'},fetcher,req('lat=0&lon=0'));assert.equal(r.status,429);assert.equal(r.body.error.code,'quota_wait');assert.equal(calls,1);DB.sql.close();});
test('same area concurrent misses share a D1 lease',async()=>{const DB=database();let release;const pending=new Promise(r=>release=r);let entered;const started=new Promise(r=>entered=r);const first=run({DB},async()=>{entered();await pending;return Response.json(body());});await started;const second=await run({DB},async()=>{throw new Error('must not fetch twice');});assert.equal(second.status,429);assert.equal(second.body.error.code,'refresh_in_progress');release();assert.ok((await first).body.data);DB.sql.close();});
test('origin/method/storage failures do not call source',async()=>{const fail=async()=>{throw new Error('not called');};assert.equal((await run({},fail)).status,503);assert.equal((await run({},fail,req('',{method:'POST'}))).status,405);assert.equal((await run({},fail,req('',{headers:{Origin:'https://evil.example'}}))).status,403);});
test('bad JSON, redirects and excessive response size are not cached',async()=>{for(const response of [new Response('not-json'),new Response('',{status:302,headers:{Location:'https://elsewhere.example'}}),new Response('big',{headers:{'Content-Length':'1500001'}})]){const DB=database();const r=await run({DB},async()=>response);assert.equal(r.status,502);assert.equal(DB.sql.prepare('SELECT COUNT(*) AS n FROM gateway_cache').get().n,0);DB.sql.close();}});
test('strict key mode does not fallback and anonymous mode never sends a configured key',async()=>{const DB=database();let calls=0;const a=await run({DB,ADSBLOL_API_KEY:'test',PLANEHERE_AUTH_MODE:'key'},async()=>{calls++;return new Response('',{status:403});});assert.equal(a.status,502);assert.equal(calls,1);const b=await run({DB,ADSBLOL_API_KEY:'test',PLANEHERE_AUTH_MODE:'anonymous'},async(u,opt)=>{assert.equal(opt.headers['x-api-key'],undefined);return Response.json(body());});assert.ok(b.body.data);DB.sql.close();});
test('generic 403 is not treated as key expiry, explicit key-error 403 can fall back',async()=>{for(const [detail,expectedCalls] of [[{error:'policy blocked'},1],[{error:'api_key_expired'},2]]){const DB=database();let calls=0;const result=await run({DB,ADSBLOL_API_KEY:'test',PLANEHERE_AUTH_MODE:'auto'},async(u,opt)=>{calls++;return opt.headers['x-api-key']?Response.json(detail,{status:403}):Response.json(body());});assert.equal(calls,expectedCalls);assert.equal(result.status,expectedCalls===1?502:undefined);DB.sql.close();}});

test('a leftover optional key does not disable the public tier or its daily cap',async()=>{
  const DB=database();
  try {
    const env={DB,ADSBLOL_API_KEY:'unused-secret',PLANEHERE_DAILY_LIMIT:'1000'};
    const hit=await run(env,async(url,options)=>{
      assert.equal(options.headers['x-api-key'],undefined);
      assert.equal(options.redirect,'manual');
      return Response.json(body());
    });
    assert.equal(hit.body.data.access_mode,'anonymous');
    assert.equal(DB.sql.prepare("SELECT hits FROM gateway_budget WHERE id LIKE 'planehere:anonymous:%'").get().hits,1);
    DB.sql.exec("UPDATE gateway_budget SET hits=450 WHERE id LIKE 'planehere:anonymous:%'");
    const capped=await run(env,async()=>assert.fail('must respect the anonymous allowance'),req('lat=49&lon=-123'));
    assert.equal(capped.status,429);
    assert.equal(capped.body.error.code,'quota_wait');
  } finally {DB.sql.close();}
});
test('explicit credentials still work and errors never echo provider content',async()=>{
  const DB=database();
  try {
    const env={DB,ADSBLOL_API_KEY:'test-secret',PLANEHERE_AUTH_MODE:'key'};
    const good=await run(env,async(url,options)=>{
      assert.equal(options.headers['x-api-key'],'test-secret');
      return Response.json(body());
    });
    assert.equal(good.body.data.access_mode,'key');
    for(const [status,code] of [[401,'source_authentication'],[302,'source_redirect'],[403,'source_unavailable']]){
      const result=await run(env,async()=>new Response('private upstream',{status}),req('lat=49&lon=-123'));
      assert.equal(result.body.error.code,code);
      assert.doesNotMatch(JSON.stringify(result),/private|secret/);
      if(status===403)assert.match(result.body.error.message,/HTTP 403/);
    }
  } finally {DB.sql.close();}
});
