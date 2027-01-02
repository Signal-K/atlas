// Single direct read from the exact approved branch's encrypted GitHub secret.
// Output deliberately excludes request URL, response body, keys and error text.
export async function probePreviewProvider(env, apiFetch = fetch) {
  if (env.GITHUB_REF_NAME !== 'review/atlas-landing-functional-20270102' || env.GITHUB_REPOSITORY?.toLowerCase() !== 'signal-k/atlas') return {status:null,category:'wrong_review_ref'}
  if (!env.DARKSKYSITES_API_KEY) return {status:null,category:'missing_secret'}
  try {
    const r = await apiFetch('https://darkskysites.com/api/sqm?lat=51.51&lng=-0.13',{
      headers:{'x-api-key':env.DARKSKYSITES_API_KEY,Accept:'application/json'},
      signal:AbortSignal.timeout(10000),redirect:'error'
    })
    if (!r.ok) return {status:r.status,category:r.status===401?'invalid_auth':r.status===403?'access_denied':r.status===429?'quota':r.status>=500?'provider_failure':r.status===404||r.status===422?'coverage_unavailable':'unexpected_http'}
    let p
    try {p=await r.json()} catch {return {status:r.status,category:'invalid_json'}}
    const number = x => typeof x==='number'&&Number.isFinite(x)
    if (!p || !number(p.sqm) || p.sqm<=0 || !number(p.bortleClass) || !p.dataset || !p.quality || !Array.isArray(p.quality.flags)) return {status:r.status,category:'unexpected_schema'}
    return {status:r.status,category:'valid_schema'}
  } catch (e) {
    return {status:null,category:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'transport_failure'}
  }
}
if(import.meta.main){
  const result=await probePreviewProvider(process.env)
  console.log('DarkSkySites diagnostic: HTTP '+(result.status??'none')+'; '+result.category)
  if(result.category!=='valid_schema') process.exitCode=1
}
