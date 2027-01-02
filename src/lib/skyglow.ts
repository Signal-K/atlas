import { pocketBaseUrl } from './pocketbase'
export interface SkyBrightness {
  sqm: number | null
  bortleClass: number | null
  dataset: { id: string; year: number; month: number; fallbackUsed: boolean; fallbackFrom: string | null; fallbackReason: string | null }
  quality: { status: string; method: string; coverageVerified: boolean; flags: string[] }
}
export const skyglowLabel = (reading: SkyBrightness | null) => reading?.bortleClass == null ? 'Unavailable' : reading.bortleClass >= 6 ? 'Bright city sky' : reading.bortleClass <= 3 ? 'Darker sky' : 'Some skyglow'
export const skyglowAdvice = (reading: SkyBrightness | null) => reading?.bortleClass == null ? null : reading.bortleClass >= 6 ? 'City lights hide faint objects. On a clear night, start with the Moon or bright planets.' : reading.bortleClass <= 3 ? 'If the sky is clear and the Moon is dim, try fainter objects.' : 'Start with bright objects and find a spot away from streetlights.'
export async function fetchSkyglow(lat: number, lng: number, signal?: AbortSignal): Promise<SkyBrightness> {
  const url = new URL('/api/atlas/v1/light-pollution', pocketBaseUrl)
  url.searchParams.set('lat', String(lat))
  url.searchParams.set('lng', String(lng))
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(9000)]) : AbortSignal.timeout(9000), credentials: 'omit' })
  if (!response.ok) throw new Error(response.status === 429 ? 'limited' : 'unavailable')
  const r = await response.json() as SkyBrightness
  if (!r.dataset || !r.quality || !Number.isInteger(r.dataset.year) || !Number.isInteger(r.dataset.month) || r.dataset.month < 1 || r.dataset.month > 12 || typeof r.dataset.fallbackUsed !== 'boolean' || typeof r.quality.coverageVerified !== 'boolean' || !Array.isArray(r.quality.flags)) throw new Error('unavailable')
  if (r.sqm === null && r.bortleClass === null) return r
  if (typeof r.sqm !== 'number' || !Number.isFinite(r.sqm) || r.sqm <= 0 || r.sqm > 30 || typeof r.bortleClass !== 'number' || !Number.isInteger(r.bortleClass) || r.bortleClass < 1 || r.bortleClass > 9 || /zero|missing|invalid|no[_ -]?data|unavailable/i.test([r.quality.status,...r.quality.flags].join(' '))) throw new Error('unavailable')
  return r
}
