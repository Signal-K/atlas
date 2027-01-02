// Review-only DarkSkySites proxy. Nothing supplied by the client chooses an
// upstream host, key, method, dataset, batch size or URL.
export interface SkyBrightness {
  sqm: number | null
  bortleClass: number | null
  dataset: { id: string; year: number; month: number; fallbackUsed: boolean; fallbackFrom: string | null; fallbackReason: string | null }
  quality: { status: string; method: string; coverageVerified: boolean; flags: string[] }
}
type CachePort = { match(key: Request): Promise<Response | undefined>; put(key: Request, response: Response): Promise<void> }
type Env = { DARKSKYSITES_API_KEY?: string; DARKSKYSITES_PREVIEW_ENABLED?: string }
type Context = { request: Request; env: Env; waitUntil(promise: Promise<unknown>): void }
const TTL_SECONDS = 86400
const pending = new Map<string, Promise<Response>>()
let lastUpstreamAt = 0
let blockedUntil = 0
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, {status, headers: {'Cache-Control': 'no-store', ...headers}})
const failure = (reason: string, status: number, headers?: Record<string,string>) => json({error: reason}, status, headers)
const string = (x: unknown, max = 180) => typeof x === 'string' && x.length > 0 && x.length <= max ? x : null
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
function coord(value: string | null, limit: number): string | null {
  if (value === null || !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return null
  const n = Number(value)
  return Number.isFinite(n) && Math.abs(n) <= limit ? (Math.round(n * 100) / 100).toFixed(2) : null
}
export function parseBrightness(value: unknown, lat: number, lng: number): SkyBrightness | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (!finite(v.latitude) || !finite(v.longitude) || Math.abs(v.latitude-lat) > .015 || Math.abs(v.longitude-lng) > .015) return null
  if (!v.dataset || typeof v.dataset !== 'object' || !v.quality || typeof v.quality !== 'object') return null
  const d = v.dataset as Record<string, unknown>, q = v.quality as Record<string, unknown>
  const id = string(d.id), status = string(q.status), method = string(q.method)
  if (!id || !status || !method || !finite(d.year) || !Number.isInteger(d.year) || d.year < 1900 || d.year > new Date().getUTCFullYear() || !finite(d.month) || !Number.isInteger(d.month) || d.month < 1 || d.month > 12 || typeof d.fallbackUsed !== 'boolean' || typeof q.coverageVerified !== 'boolean' || !Array.isArray(q.flags) || q.flags.length > 32 || !q.flags.every(flag => string(flag) !== null)) return null
  const flags = q.flags as string[]
  const invalid = /zero|missing|invalid|no[_ -]?data|unavailable/i.test([status,...flags].join(' '))
  // Unverified coverage is normal for this model. A suspect zero or invalid
  // source is not a dark sky and must never drive an observing recommendation.
  const hasModel = !invalid && finite(v.sqm) && v.sqm > 0 && v.sqm <= 30 && finite(v.bortleClass) && Number.isInteger(v.bortleClass) && v.bortleClass >= 1 && v.bortleClass <= 9
  if (!hasModel && !invalid) return null
  return {
    sqm: hasModel ? v.sqm as number : null,
    bortleClass: hasModel ? v.bortleClass as number : null,
    dataset: {id, year:d.year, month:d.month, fallbackUsed:d.fallbackUsed, fallbackFrom:string(d.fallbackFrom), fallbackReason:string(d.fallbackReason)},
    quality: {status,method,coverageVerified:q.coverageVerified,flags}
  }
}
export async function handleLightPollution(context: Context, cache?: CachePort, upstream: typeof fetch = fetch): Promise<Response> {
  const {request,env} = context, url = new URL(request.url)
  if (request.method !== 'GET') return failure('method',405,{'Allow':'GET'})
  // Secret is enabled only on the preview environment, not master/custom host.
  if (env.DARKSKYSITES_PREVIEW_ENABLED !== '1' || !/^[a-z0-9-]+\.atlas-4xz\.pages\.dev$/.test(url.hostname) || !env.DARKSKYSITES_API_KEY) return failure('not_configured',503)
  if (request.headers.get('x-atlas-preview') !== '1' || (request.headers.get('sec-fetch-site') && request.headers.get('sec-fetch-site') !== 'same-origin') || (request.headers.get('origin') && request.headers.get('origin') !== url.origin)) return failure('origin',403)
  if ([...url.searchParams.keys()].some(k => k !== 'lat' && k !== 'lng') || url.searchParams.getAll('lat').length !== 1 || url.searchParams.getAll('lng').length !== 1) return failure('coordinates',400)
  const lat = coord(url.searchParams.get('lat'),90), lng = coord(url.searchParams.get('lng'),180)
  if (lat === null || lng === null) return failure('coordinates',400)
  const canonical = new URL('/api/landing-review/light-pollution',url.origin)
  canonical.searchParams.set('lat',lat); canonical.searchParams.set('lng',lng)
  const key = new Request(canonical)
  const cached = await cache?.match(key).catch(() => undefined)
  if (cached) return cached
  const existing = pending.get(canonical.href)
  if (existing) return (await existing).clone()
  // Best-effort per-isolate pacing; the provider's global allowance remains
  // authoritative. No automatic quota retries, no paid overages.
  const now = Date.now()
  if (now < blockedUntil || now - lastUpstreamAt < 500) return failure('rate_limited',429,{'Retry-After':String(Math.max(1,Math.ceil((blockedUntil-now)/1000)))})
  lastUpstreamAt = now
  const load = (async () => {
    try {
      const target = new URL('https://darkskysites.com/api/sqm')
      target.searchParams.set('lat',lat);target.searchParams.set('lng',lng)
      const response = await upstream(target,{headers:{'x-api-key':env.DARKSKYSITES_API_KEY!,'Accept':'application/json'},signal:AbortSignal.timeout(6000),redirect:'manual'})
      // Pages may use pre-2026-12-22 compatibility dates where redirect:error
      // throws before any request. Manual + explicit rejection is fail-closed
      // on every 3xx, and the key is never forwarded to a redirect destination.
      if (response.status >= 300 && response.status < 400) return failure('provider_redirect_rejected',502)
      if (response.status === 429) {
        const retry = Math.max(1,Math.min(86400,Number(response.headers.get('Retry-After')) || 60))
        blockedUntil = Date.now()+retry*1000
        return failure('rate_limited',429,{'Retry-After':String(retry)})
      }
      if (response.status === 404 || response.status === 422) return failure('coverage_unavailable',404)
      if (response.status === 401) return failure('provider_auth_rejected',503)
      if (response.status === 403) return failure('provider_access_denied',503)
      if (!response.ok) return failure(response.status >= 500 ? 'provider_http_failure' : 'provider_unexpected_http',503)
      const value = parseBrightness(await response.json(),Number(lat),Number(lng))
      if (!value) return failure('invalid_response',502)
      const result = json(value,200,value.sqm !== null ? {'Cache-Control': 'public, max-age='+TTL_SECONDS} : {})
      if (cache && value.sqm !== null) context.waitUntil(cache.put(key,result.clone()).catch(() => {}))
      return result
    } catch (error) { return failure(error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'provider_timeout' : 'provider_transport_or_invalid_json',503) }
  })()
  pending.set(canonical.href,load)
  try { return (await load).clone() } finally { pending.delete(canonical.href) }
}
export function onRequest(context: Context): Promise<Response> {
  const cache = (globalThis.caches as CacheStorage & { default?: CachePort })?.default
  return handleLightPollution(context,cache)
}
