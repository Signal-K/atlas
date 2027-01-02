// GitHub Actions only. Cloudflare's documented PATCH env_vars semantics
// preserve omitted keys; deletion requires explicit null. Send only the two
// review bindings, never the existing secret values or production config.
const REVIEW_BRANCH = 'review/atlas-landing-functional-20270102'
const BINDINGS = ['DARKSKYSITES_API_KEY', 'DARKSKYSITES_PREVIEW_ENABLED']
const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable) : Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]))
  : value
const equal = (a,b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b))
const withoutBindings = config => ({
  ...config, env_vars: Object.fromEntries(Object.entries(config?.env_vars ?? {}).filter(([name]) => !BINDINGS.includes(name))),
})
const check = (condition,message) => { if (!condition) throw new Error(message) }

export async function configurePreview(env, apiFetch = fetch, report = () => {}) {
  check(env.GITHUB_REF_NAME === REVIEW_BRANCH && env.GITHUB_REPOSITORY?.toLowerCase() === 'signal-k/atlas', 'Unexpected review ref or repository')
  const account = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_API_TOKEN, key = env.DARKSKYSITES_API_KEY
  check(typeof account === 'string' && /^[a-f0-9]{32}$/i.test(account) && token && key, 'Required encrypted deployment bindings missing')
  const url = 'https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/atlas'
  const api = async (method, body) => {
    const response = await apiFetch(url, {
      method,
      headers: {Authorization: 'Bearer '+token, 'Content-Type':'application/json', Accept:'application/json'},
      ...(body ? {body:JSON.stringify(body)} : {}),
      signal:AbortSignal.timeout(20000), redirect:'error'
    })
    // Never log response bodies, errors from fetch, env values or token-bearing headers.
    check(response.ok,'Cloudflare Pages API '+method+' failed (HTTP '+response.status+')')
    const data = await response.json()
    check(data.success === true && data.result?.name === 'atlas','Cloudflare Pages API rejected request or unexpected project')
    return data.result
  }
  const before = await api('GET')
  check(typeof before.production_branch === 'string' && before.production_branch.length > 0 && !before.production_branch.startsWith('review/'),'Unexpected Pages production ref')
  check(before.deployment_configs?.preview && before.deployment_configs?.production,'Pages configurations unavailable')
  // No production configuration or unrelated preview keys appear in this request.
  await api('PATCH', {deployment_configs:{preview:{env_vars:{
    DARKSKYSITES_API_KEY:{type:'secret_text',value:key},
    DARKSKYSITES_PREVIEW_ENABLED:{type:'plain_text',value:'1'}
  }}}})
  const after = await api('GET')
  check(after.production_branch === before.production_branch && equal(after.deployment_configs?.production,before.deployment_configs.production),'Production configuration changed unexpectedly; stop deployment')
  check(equal(withoutBindings(after.deployment_configs?.preview),withoutBindings(before.deployment_configs.preview)),'Unrelated Preview configuration changed; stop deployment')
  const bindings = after.deployment_configs?.preview?.env_vars
  check(bindings?.DARKSKYSITES_API_KEY?.type === 'secret_text' && bindings?.DARKSKYSITES_PREVIEW_ENABLED?.type === 'plain_text' && bindings?.DARKSKYSITES_PREVIEW_ENABLED?.value === '1','Required preview binding verification failed')
  report('Verified preview binding names and types: DARKSKYSITES_API_KEY (secret_text), DARKSKYSITES_PREVIEW_ENABLED (plain_text); production and unrelated Preview settings unchanged.')
}
if (import.meta.main) {
  try { await configurePreview(process.env,fetch,console.log) }
  catch (error) {
    // Only own safe enumerated errors; unexpected fetch/parse failures can
    // contain URLs/headers, so avoid serializing the exception.
    const message = error instanceof Error && /^(Unexpected review ref|Required encrypted deployment|Cloudflare Pages API |Unexpected Pages production|Pages configurations unavailable|Production configuration changed|Unrelated Preview configuration changed|Required preview binding verification)/.test(error.message) ? error.message : 'Cloudflare preview binding setup failed'
    console.error(message); process.exitCode=1
  }
}
