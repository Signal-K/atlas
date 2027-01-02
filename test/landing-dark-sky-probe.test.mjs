import assert from 'node:assert/strict'
import test from 'node:test'
import {probePreviewProvider} from '../scripts/probe-preview-dark-sky.mjs'
const env={GITHUB_REF_NAME:'review/atlas-landing-functional-20270102',GITHUB_REPOSITORY:'Signal-K/atlas',DARKSKYSITES_API_KEY:'fixture-only'}
test('one diagnostic request with fixed URL and header; only status/category returned',async()=>{
  let calls=0
  const result=await probePreviewProvider(env,async(url,opts)=>{
    calls++;assert.equal(url,'https://darkskysites.com/api/sqm?lat=51.51&lng=-0.13')
    assert.equal(opts.headers['x-api-key'],env.DARKSKYSITES_API_KEY)
    assert.equal(opts.redirect,'error')
    return Response.json({sqm:18.47,bortleClass:7,dataset:{},quality:{flags:[]},unexpectedPrivate:'must not print'})
  })
  assert.equal(calls,1);assert.deepEqual(result,{status:200,category:'valid_schema'})
})
test('diagnostic categories distinguish auth/access/coverage/quota/upstream errors and fail closed',async()=>{
  for(const [status,category] of [[401,'invalid_auth'],[403,'access_denied'],[404,'coverage_unavailable'],[429,'quota'],[503,'provider_failure'],[400,'unexpected_http'],[200,'unexpected_schema']]){
    assert.deepEqual(await probePreviewProvider(env,async()=>Response.json({private:'ignored'},{status})),{status,category})
  }
  assert.deepEqual(await probePreviewProvider({...env,GITHUB_REF_NAME:'master'},()=>{throw Error('must not call')}),{status:null,category:'wrong_review_ref'})
  assert.deepEqual(await probePreviewProvider({...env,DARKSKYSITES_API_KEY:''},()=>{throw Error('must not call')}),{status:null,category:'missing_secret'})
  assert.deepEqual(await probePreviewProvider(env,async()=>{throw Error('secret not logged')}),{status:null,category:'transport_failure'})
})
