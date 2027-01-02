import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { cityLabel, type City } from '../lib/cities'
import { LocationSearchInput } from '../components/LocationSearchInput'
import { fetchViewingForecast, localDateKey, type ViewingForecast } from '../lib/weather'
import { moonIlluminationPctAt, moonPhaseNameAt } from '../lib/moonPhase'
import { buildPhotoTargets } from '../lib/photoPlanner'
import { directionsUrl, rankDarkSkySites } from '../lib/darkSky'
import { zonedWallTimeToUtc } from '../lib/timeZone'
import type { SkyBrightness } from '../../functions/api/landing-review/light-pollution'
import './review.css'

function SkyReview() {
  const [query, setQuery] = useState('')
  const [city, setCity] = useState<City | null>(null)
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [status, setStatus] = useState<'idle'|'loading'|'ready'|'error'>('idle')
  const [retry, setRetry] = useState(0)
  const [brightness, setBrightness] = useState<SkyBrightness | null>(null)
  const [brightnessStatus, setBrightnessStatus] = useState<'idle'|'loading'|'ready'|'unavailable'|'limited'>('idle')
  useEffect(() => {
    if (!city) return
    const controller = new AbortController()
    let active = true
    setBrightness(null); setBrightnessStatus('loading')
    const params = new URLSearchParams({lat: String(city.lat), lng: String(city.lon)})
    fetch('/api/landing-review/light-pollution?' + params, {headers: {'x-atlas-preview':'1'}, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)])})
      .then(async response => {
        if (!active) return
        if (!response.ok) { setBrightnessStatus(response.status === 429 ? 'limited' : 'unavailable'); return }
        const data = await response.json() as SkyBrightness
        if (!active) return
        if (!data.dataset || !data.quality || (data.sqm !== null && !Number.isFinite(data.sqm))) throw new Error('Invalid model')
        setBrightness(data); setBrightnessStatus('ready')
      }).catch(() => { if (active) setBrightnessStatus('unavailable') })
    return () => { active = false; controller.abort() }
  }, [city])
  useEffect(() => {
    if (!city) return
    let active = true
    setForecast(null)
    setStatus('loading')
    fetchViewingForecast(city.lat, city.lon, 7, true).then(data => {
      if (!active) return
      if (!data.days.length || !data.timeZone) throw new Error('No nightly data')
      setForecast(data); setStatus('ready')
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [city, retry])
  const zone = forecast?.timeZone ?? city?.timeZone
  const now = useMemo(() => new Date(), [city, forecast, retry])
  const localDate = zone ? localDateKey(now.toISOString(), zone) : undefined
  const tonight = forecast?.days.find(day => day.date === localDate)
  // Evening-date forecast and astronomy must describe the same night, even
  // when the visitor opens the preview before dawn in another timezone.
  const eveningStart = zone && localDate ? zonedWallTimeToUtc(Date.parse(localDate + 'T18:00:00Z'), zone) : null
  const photoStart = eveningStart ? new Date(Math.max(now.getTime(), eveningStart.getTime())) : null
  const moonTime = zone && localDate ? zonedWallTimeToUtc(Date.parse(localDate + 'T23:00:00Z'), zone) : null
  const moon = moonTime ? moonIlluminationPctAt(moonTime) : null
  const photos = useMemo(() => {
    if (!city || !zone || !photoStart) return []
    const times = [photoStart]
    const better = forecast?.days.find(day => day.date > (localDate ?? '') && day.cloudCoverPct < 40 && day.precipitationChancePct < 30)
    if (better) times.push(zonedWallTimeToUtc(Date.parse(better.date + 'T18:00:00Z'), zone))
    return times.flatMap(time => buildPhotoTargets(city.lat, city.lon, time, zone, 'phone', moonIlluminationPctAt(time)).slice(0, 2))
  }, [city, zone, photoStart?.getTime(), forecast, localDate])
  const trips = city ? rankDarkSkySites(city.lat, city.lon, 2) : []
  const timeLabel = (iso: string) => new Intl.DateTimeFormat(undefined, {timeZone: zone, weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}).format(new Date(iso))
  const datasetOlder = brightness ? (now.getUTCFullYear()-brightness.dataset.year)*12 + now.getUTCMonth()+1-brightness.dataset.month >= 12 : false
  const qualityNotes = brightness ? [...new Set([...brightness.quality.flags, ...(brightness.dataset.fallbackUsed && brightness.dataset.fallbackReason ? [brightness.dataset.fallbackReason] : [])])].map(note => note.replaceAll('_',' ')).join(', ') : ''
  const modelNote = brightness?.bortleClass == null ? null : brightness.bortleClass >= 6 ? 'The model suggests bright urban skies. If the weather allows, start with the Moon or bright planets; choose a darker site for faint objects.' : brightness.bortleClass <= 3 ? 'The model suggests darker skies. With clear weather and little Moon glare, try fainter targets.' : 'The model suggests some skyglow. Start with bright objects and avoid nearby lights.'
  const advice = tonight ? tonight.cloudCoverPct >= 70 || tonight.precipitationChancePct >= 50 ? 'Stay in and plan your next observation.' : tonight.cloudCoverPct >= 30 ? 'Look for a break in the clouds.' : 'Worth stepping outside tonight.' : 'Choose a city to find your sky.'
  return <div className="sky-review">
    <div className="sky-header"><div><p className="kicker">Your sky tonight</p><h2>{city ? city.name : 'Start where you are.'}</h2><p>{city && localDate ? new Intl.DateTimeFormat(undefined, {timeZone: zone, weekday: "long", month: "long", day: "numeric"}).format(eveningStart!) + " evening" : "Search a city for real sky conditions."}</p></div><label htmlFor="sky-city">Town or city<LocationSearchInput id="sky-city" value={query} onChange={setQuery} onSelect={place => { setForecast(null); setStatus('loading'); setBrightness(null); setBrightnessStatus('loading'); setCity(place); setQuery(cityLabel(place)) }} /></label></div>
    {city && <div aria-live="polite">
      <p className="sky-advice">{status === 'loading' ? 'Checking the forecast…' : status === 'error' ? 'Forecast unavailable. Check again before heading outside.' : tonight ? advice : 'No forecast available for this evening.'}</p>
      {(status === 'error' || (status === 'ready' && !tonight)) && <button onClick={() => setRetry(value => value + 1)}>Retry forecast</button>}
      <div className="sky-widgets">
        <article><span>Clouds</span><strong>{tonight ? Math.round(tonight.cloudCoverPct) + '%' : '—'}</strong><small>18:00–06:00 local mean · Open-Meteo</small></article>
        <article><span>Moon tonight</span><strong>{moon === null ? '—' : Math.round(moon) + '%'}</strong><small>{moonTime === null ? 'Location timezone unavailable' : moonPhaseNameAt(moonTime) + ' · illuminated at 23:00 local'}</small></article>
        <article><span>Light pollution</span><strong>{brightnessStatus === 'loading' ? 'Checking…' : brightness?.sqm != null ? brightness.sqm.toFixed(2) + ' SQM' : 'Unavailable'}</strong>
          {brightness ? <><small>{brightness.bortleClass != null ? 'Estimated Bortle ' + brightness.bortleClass + ' · ' : ''}Modeled overhead brightness (mag/arcsec²), not a measurement.</small>
          <small>Dataset {brightness.dataset.year}-{String(brightness.dataset.month).padStart(2,'0')}{brightness.dataset.fallbackUsed ? ' · earlier fallback' : datasetOlder ? ' · historical model' : ''} · <a href="https://darkskysites.com" target="_blank" rel="noreferrer">Light Pollution Data by DarkSkySites.com</a></small>
          <small>Quality: {brightness.quality.status}{brightness.quality.coverageVerified ? ' · coverage verified' : ' · coverage unverified'}{qualityNotes ? ' · ' + qualityNotes : ''}</small></> : <small>{brightnessStatus === 'limited' ? 'Provider limit reached. Try another time.' : brightnessStatus === 'loading' ? 'Checking the city skyglow model.' : 'No reliable model available. No estimate shown.'}</small>}
        </article>
      </div>
      {modelNote && <p className="sky-model-note">{modelNote}</p>}
      <p>{tonight && (tonight.cloudCoverPct >= 70 || tonight.precipitationChancePct >= 50) ? <a href="/app/skills">Try a learning pathway ↗</a> : <a href="/app/hub">Open the observing guide ↗</a>}</p>
      <section id="photo-opportunities"><h3>Photo opportunities</h3><p>Calculated sky positions from this evening onwards; visibility still depends on weather.</p>
        {photos.length ? photos.map(photo => <article className="sky-row" key={photo.id + photo.bestTime}><strong>{photo.title}</strong><span>{timeLabel(photo.bestTime)} · {photo.direction}</span><small>{photo.howTo}</small></article>) : <p>No suitable target calculated.</p>}
        {forecast && <p>{forecast.days.slice(1).filter(day=>day.cloudCoverPct<40).slice(0,2).map(day=>day.date).join(' · ') || 'No clearer evening in this forecast'} {forecast.days.slice(1).some(day=>day.cloudCoverPct<40) && '· clearer forecast evenings'}</p>}
      </section>
      <section><h3>Plan a sky trip</h3><p>Known observing sites near your city; approximate straight-line distance, not route conditions.</p>{trips.length ? trips.map(site => <article className="sky-row" key={site.id}><strong>{site.name}</strong><span>{Math.round(site.distanceKm)} km away</span><a href={directionsUrl(site, city, 'transit')} target="_blank" rel="noreferrer">Plan route ↗</a></article>) : <p>No nearby site in the curated directory. Try another city.</p>}</section>
    </div>}
  </div>
}
createRoot(document.getElementById('sky-root')!).render(<SkyReview />)
