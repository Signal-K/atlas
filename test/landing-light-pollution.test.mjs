import assert from 'node:assert/strict'
import test from 'node:test'
import { handleLightPollution, parseBrightness } from '../functions/api/landing-review/light-pollution.ts'

const response = (patch={}) => ({
  latitude:51.51, longitude:-.13, sqm:18.47, bortleClass:7,
  dataset:{id:'08_2026', year:2026, month:8, fallbackUsed:false, fallbackFrom:null, fallbackReason:null},
  quality:{status:'screened', method:'seasonal_temporal_v1', coverageVerified:false, flags:[]}, ...patch
})
const env = {DARKSKYSITES_PREVIEW_ENABLED:'1', DARKSKYSITES_API_KEY:'fixture-key-not-real'}
const base = 'https://fixture.atlas-4xz.pages.dev/api/landing-review/light-pollution'
const context = (query='?lat=51.5074&lng=-0.1278', opts={}) => ({
  request:new Request(base+query, {headers:{'x-atlas-preview':'1','sec-fetch-site':'same-origin'},...opts}),env,waitUntil:()=>{}
})
test('preview gate rejects missing server secret, production and cross-origin requests', async () => {
  let calls=0;const upstream=async()=>{calls++;return Response.json(response())}
  assert.equal((await handleLightPollution({...context(),env:{}},undefined,upstream)).status,503)
  assert.equal((await handleLightPollution({...context(),request:new Request('https://youratlas.cc/api/landing-review/light-pollution?lat=1&lng=2')},undefined,upstream)).status,503)
  assert.equal((await handleLightPollution(context(undefined,{headers:{'x-atlas-preview':'1','sec-fetch-site':'cross-site'}}),undefined,upstream)).status,403)
  assert.equal((await handleLightPollution(context(undefined,{method:'POST'}),undefined,upstream)).status,405)
  assert.equal(calls,0)
})
test('invalid coordinate, parameter and zero handling is honest', async () => {
  for (const query of ['?lat=&lng=0','?lat=91&lng=0','?lat=0&lng=181','?lat=NaN&lng=1','?lat=1&lat=2&lng=3','?lat=1&lng=2&date=2025-01','?lat=1&lng=2&url=https://example.com','?lat=0x1&lng=2']) {
    assert.equal((await handleLightPollution(context(query),undefined,async()=>{throw Error('must not fetch')})).status,400)
  }
  assert.equal(parseBrightness(response({sqm:0}),51.51,-.13),null)
  assert.equal(parseBrightness(response({sqm:'20.0'}),51.51,-.13),null)
  assert.equal(parseBrightness(response({bortleClass:0}),51.51,-.13),null)
  assert.equal(parseBrightness(response({quality:{}}),51.51,-.13),null)
  assert.equal(parseBrightness(response({latitude:0}),51.51,-.13),null)
  assert.equal(parseBrightness(response({dataset:{...response().dataset,month:0}}),51.51,-.13),null)
  const flagged = parseBrightness(response({sqm:22,bortleClass:1,quality:{...response().quality,status:'unverified',flags:['suspected_zero_brightness']}}),51.51,-.13)
  assert.equal(flagged.sqm,null); assert.equal(flagged.bortleClass,null)
  assert.deepEqual(flagged.quality.flags,['suspected_zero_brightness'])
})
test('valid upstream, canonical cache and request coalescing; preserve fallback and quality', async () => {
  const data = response({dataset:{...response().dataset,fallbackUsed:true,fallbackFrom:'09_2026',fallbackReason:'seasonal_screening'},quality:{...response().quality,flags:['seasonal_screening']},usage:{private:'discard'}})
  const cache = new Map(); const port={match:async key=>cache.get(key.url)?.clone(),put:async(key,value)=>{cache.set(key.url,value.clone())}}
  const writes=[]; const ctx={...context(),waitUntil:p=>writes.push(p)};let calls=0
  const upstream=async(url,opts)=>{calls++; assert.equal(url.toString(),'https://darkskysites.com/api/sqm?lat=51.51&lng=-0.13'); assert.equal(opts.headers['x-api-key'],env.DARKSKYSITES_API_KEY); assert.equal(opts.redirect,'manual'); return Response.json(data)}
  const [a,b]=await Promise.all([handleLightPollution(ctx,port,upstream),handleLightPollution(ctx,port,upstream)])
  assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(calls,1);const result=await a.json()
  assert.equal(result.sqm,18.47); assert.equal(result.bortleClass,7); assert.equal(result.quality.coverageVerified,false)
  assert.deepEqual(result.quality.flags,['seasonal_screening']);assert.equal(result.dataset.fallbackReason,'seasonal_screening')
  assert.equal(result.dataset.fallbackUsed,true);assert.equal(result.usage,undefined)
  assert.match(a.headers.get('Cache-Control'),/86400/)
  await Promise.all(writes)
  const cached=await handleLightPollution(context('?lat=51.5084&lng=-0.1268'),port,upstream)
  assert.equal(cached.status,200);assert.equal(calls,1);assert.equal((await cached.json()).sqm,18.47)
})
test('provider errors never become darkness; unknown coverage, invalid success, down and quota', async () => {
  // Isolate clock for the best-effort pacing gate, no network.
  const orig=Date.now; let t=orig()+1000;Date.now=()=>t
  try {
    for (const [status,body,expected] of [[301,{},502],[302,{},502],[303,{},502],[307,{},502],[308,{},502],[401,{},503],[503,{},503],[404,{},404],[422,{},404],[200,{sqm:0},502]]) {
      t+=1000
      let calls=0
      const r=await handleLightPollution(context(),undefined,async(url,opts)=>{calls++;assert.equal(opts.redirect,'manual');assert.match(String(url),/^https:\/\/darkskysites\.com\/api\/sqm\?/);return Response.json(body,{status,headers:status>=300&&status<400?{Location:'https://untrusted.invalid/collect'}:{}})})
      assert.equal(calls,1)
      assert.equal(r.status,expected);assert.equal(r.headers.get('Cache-Control'),'no-store')
      assert.equal((await r.json()).sqm,undefined)
    }
    t+=1000
    const quota=await handleLightPollution(context(),undefined,async()=>Response.json({},{status:429,headers:{'Retry-After':'18'}}))
    assert.equal(quota.status,429);assert.equal(quota.headers.get('Retry-After'),'18')
    const blocked=await handleLightPollution(context(),undefined,async()=>{throw Error('must not retry')})
    assert.equal(blocked.status,429)
  } finally { Date.now=orig }
})
