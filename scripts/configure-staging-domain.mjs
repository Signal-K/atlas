// Configure the Pages staging hostname without modifying an existing DNS record.
const token = process.env.CLOUDFLARE_API_TOKEN
const account = process.env.CLOUDFLARE_ACCOUNT_ID
if (!token || !account) throw new Error('Cloudflare API token and account ID are required')
const host = 'staging.youratlas.cc'
const target = 'staging.atlas-4xz.pages.dev'

async function api(path, options = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  const body = await response.json()
  if (!response.ok || !body.success) {
    throw new Error(`Cloudflare ${options.method || 'GET'} ${path} failed (${response.status}): ${JSON.stringify(body.errors)}`)
  }
  return body.result
}

const zones = await api('/zones?name=youratlas.cc&status=active')
if (zones.length !== 1) throw new Error('Expected exactly one active youratlas.cc zone')
const zone = zones[0].id
const records = await api(`/zones/${zone}/dns_records?name=${host}`)
if (records.length > 1 || (records.length === 1 && (records[0].type !== 'CNAME' || records[0].content !== target || !records[0].proxied))) {
  throw new Error(`${host} already has a different DNS record; inspect it before proceeding`)
}
const path = `/accounts/${account}/pages/projects/atlas/domains`
const domains = await api(path)
if (!records.length) {
  await api(`/zones/${zone}/dns_records`, {
    method: 'POST', body: JSON.stringify({ type: 'CNAME', name: host, content: target, proxied: true, ttl: 1 }),
  })
  console.log(`Created proxied CNAME ${host} -> ${target}`)
}
if (!domains.some((domain) => domain.name === host)) {
  await api(path, { method: 'POST', body: JSON.stringify({ name: host }) })
  console.log(`Registered ${host} with the Atlas Pages project`)
} else console.log(`${host} is already registered with Atlas Pages`)
