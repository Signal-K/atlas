import assert from 'node:assert/strict'
import test from 'node:test'
import { configurePreview } from '../scripts/configure-preview-dark-sky.mjs'
const env={GITHUB_REF_NAME:'review/atlas-landing-functional-20270102',GITHUB_REPOSITORY:'Signal-K/atlas',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-cf-token',DARKSKYSITES_API_KEY:'fixture-dss-token'}
const project=()=>({name:'atlas',production_branch:'master',deployment_configs:{production:{env_vars:{KEEP_PROD:{type:'secret_text',value:null}}},preview:{compatibility_date:'2026-01-01',env_vars:{KEEP_PREVIEW:{type:'secret_text',value:null},OTHER:{type:'plain_text',value:'fixture'}}}}})
test('branch gate prevents all network outside exact preview',async()=>{
  for (const e of [{...env,GITHUB_REF_NAME:'master'},{...env,GITHUB_REPOSITORY:'other/atlas'},{...env,DARKSKYSITES_API_KEY:''}]) {
    await assert.rejects(configurePreview(e,()=>{throw Error('unexpected network')}),/Unexpected review ref|Required encrypted deployment/)
  }
})
test('patch is exactly preview two named keys; validates types and preserves production and other preview settings',async()=>{
  const data=project(),methods=[],logs=[]
  await configurePreview(env,async(url,opts)=>{
    assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/pages/projects/atlas')
    assert.equal(opts.headers.Authorization,'Bearer '+env.CLOUDFLARE_API_TOKEN);methods.push(opts.method)
    if(opts.method==='PATCH'){
      const patch=JSON.parse(opts.body)
      assert.deepEqual(patch,{deployment_configs:{preview:{env_vars:{
        DARKSKYSITES_API_KEY:{type:'secret_text',value:env.DARKSKYSITES_API_KEY},
        DARKSKYSITES_PREVIEW_ENABLED:{type:'plain_text',value:'1'}
      }}}})
      Object.assign(data.deployment_configs.preview.env_vars,patch.deployment_configs.preview.env_vars)
      data.deployment_configs.preview.env_vars.DARKSKYSITES_API_KEY.value=null
    }
    return Response.json({success:true,result:data})
  },s=>logs.push(s))
  assert.deepEqual(methods,['GET','PATCH','GET'])
  assert.ok(!logs.join(' ').includes(env.DARKSKYSITES_API_KEY))
  assert.ok(logs[0].includes('production and unrelated Preview settings unchanged'))
})
test('fails closed if Cloudflare unexpectedly alters production or deletes other preview bindings',async()=>{
  for(const mutation of [p=>delete p.deployment_configs.preview.env_vars.KEEP_PREVIEW,p=>p.production_branch='changed',p=>delete p.deployment_configs.production.env_vars.KEEP_PROD]){
    const data=project()
    await assert.rejects(configurePreview(env,async(_,opts)=>{
      if(opts.method==='PATCH'){
        Object.assign(data.deployment_configs.preview.env_vars,JSON.parse(opts.body).deployment_configs.preview.env_vars)
        mutation(data)
      }
      return Response.json({success:true,result:data})
    }),/Unrelated Preview configuration changed|Production configuration changed/)
  }
})
