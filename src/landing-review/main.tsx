import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { cityLabel, type City } from '../lib/cities'
import { LocationSearchInput } from '../components/LocationSearchInput'
import { fetchViewingForecast, localDateKey, type ViewingForecast } from '../lib/weather'
import { isMoonWaxingAt, moonIlluminationPctAt, moonPhaseNameAt } from '../lib/moonPhase'
import { moonLitPath } from '../lib/moonDisc.mjs'
import { buildPhotoTargets } from '../lib/photoPlanner'
import { directionsUrl, rankDarkSkySites } from '../lib/darkSky'
import { zonedWallTimeToUtc } from '../lib/timeZone'
import type { SkyBrightness } from '../../functions/api/landing-review/light-pollution'
import './review.css'


type GlyphName = 'cloud' | 'moon' | 'sky' | 'search' | 'camera' | 'pin' | 'clock' | 'arrow' | 'book' | 'spark' | 'route'
function Glyph({name, size = 22}: {name: GlyphName; size?:number}) {
  const paths: Record<GlyphName,string> = {
    cloud:'M6 17a4 4 0 0 1-.5-8A6 6 0 0 1 17 8a4.5 4.5 0 0 1 .5 9H6Z',
    moon:'M20 15.6A9 9 0 0 1 8.4 4 9 9 0 1 0 20 15.6Z',
    sky:'M3 17h18M5 14V9m7 5V5m7 9v-3M3 20h18',
    search:'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Zm5-2L21 21',
    camera:'M3 7h4l2-3h6l2 3h4v13H3V7Zm9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    pin:'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11Zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2',
    arrow:'M4 12h15m-6-6 6 6-6 6',
    book:'M3 5a10 10 0 0 1 9 2 10 10 0 0 1 9-2v14a10 10 0 0 0-9 2 10 10 0 0 0-9-2V5Zm9 2v14',
    spark:'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z',
    route:'M5 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 7v6h14v4'
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
function IconTile({name}: {name:GlyphName}) { return <span className="sky-icon"><Glyph name={name}/></span> }
function MoonGraphic({fraction,date,latitude}: {fraction:number;date:Date;latitude:number}) {
  return <svg className="moon-readout" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="24" fill="#111c32" stroke="#777b9b"/><path d={moonLitPath({cx:28,cy:28,r:23.5,illuminatedFraction:fraction,waxing:isMoonWaxingAt(date),southernHemisphere:latitude<0})} fill="#f6efd9"/></svg>
}
function SkyglowScale({value}: {value:number}) {
  return <div className="skyglow-scale" aria-hidden="true">{Array.from({length:9},(_,i)=><span key={i} className={i+1===value?'selected':''}/>)}</div>
}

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
  const cloudy = Boolean(tonight && (tonight.cloudCoverPct >= 70 || tonight.precipitationChancePct >= 50))
  const verdictTone = status !== 'ready' || !tonight ? 'unknown' : cloudy ? 'poor' : tonight.cloudCoverPct >= 30 ? 'mixed' : 'good'
  const glowLabel = brightness?.bortleClass == null ? (brightnessStatus === 'loading' ? 'Checking…' : 'Unavailable') : brightness.bortleClass >= 6 ? 'Bright city sky' : brightness.bortleClass <= 3 ? 'Darker sky' : 'Some skyglow'
  return <div className="sky-review">
    <div className="sky-header">
      <div className="sky-header-intro"><IconTile name="spark"/><div><p className="sky-eyebrow">Your sky tonight</p><h2>{city ? city.name : 'Start where you are.'}</h2><p>{city && localDate ? new Intl.DateTimeFormat(undefined, {timeZone: zone, weekday: "long", month: "long", day: "numeric"}).format(eveningStart!) + " evening" : "Search a city for real sky conditions."}</p></div></div>
      <label htmlFor="sky-city">Town or city<div className="sky-search-wrap"><Glyph name="search" size={19}/><LocationSearchInput id="sky-city" value={query} onChange={setQuery} onSelect={place => { setForecast(null); setStatus('loading'); setBrightness(null); setBrightnessStatus('loading'); setCity(place); setQuery(cityLabel(place)) }} /></div></label>
    </div>
    {city && <div aria-live="polite" className="sky-result">
      <div className={'sky-verdict-card '+verdictTone}>
        <div className="sky-verdict-copy"><IconTile name={cloudy ? 'cloud' : status === 'ready' && tonight ? 'spark' : 'sky'}/><div><p className="sky-eyebrow">Tonight’s recommendation</p><p className="sky-advice">{status === 'loading' ? 'Checking the forecast…' : status === 'error' ? 'Forecast unavailable. Check again before heading outside.' : tonight ? advice : 'No forecast available for this evening.'}</p>{modelNote && <p className="sky-model-note">{modelNote}</p>}</div></div>
        <div className="sky-verdict-actions">{(status === 'error' || (status === 'ready' && !tonight)) && <button className="sky-retry" onClick={() => setRetry(value => value + 1)}>Retry forecast</button>}<a className="sky-primary" href={cloudy ? '/app/skills' : '/app/hub'}><Glyph name={cloudy?'book':'spark'} size={18}/>{cloudy ? 'Try a learning pathway' : 'Open the observing guide'}<Glyph name="arrow" size={18}/></a></div>
      </div>
      <div className="sky-widgets">
        <article><div className="metric-label"><IconTile name="cloud"/><span>Clouds</span></div><div className="metric-value"><strong>{tonight ? Math.round(tonight.cloudCoverPct) + '%' : '—'}</strong>{tonight && <div className="cloud-track" aria-hidden="true"><i style={{width:Math.max(0,Math.min(100,tonight.cloudCoverPct))+'%'}}/></div>}</div><small>18:00–06:00 local mean · Open-Meteo</small></article>
        <article><div className="metric-label"><IconTile name="moon"/><span>Moon tonight</span></div><div className="metric-value"><strong>{moon === null ? '—' : Math.round(moon) + '%'}</strong>{moon !== null && moonTime && <MoonGraphic fraction={moon/100} date={moonTime} latitude={city.lat}/>}</div><small>{moonTime === null ? 'Location timezone unavailable' : moonPhaseNameAt(moonTime) + ' · illuminated at 23:00 local'}</small></article>
        <article><div className="metric-label"><IconTile name="sky"/><span>Light pollution</span></div><div className="metric-value glow-value"><strong>{glowLabel}</strong>{brightness?.bortleClass != null && <SkyglowScale value={brightness.bortleClass}/>}</div>
          {brightness ? <><small>Modeled skyglow · {brightness.quality.coverageVerified ? 'coverage verified' : 'coverage unverified'} · {brightness.dataset.year}-{String(brightness.dataset.month).padStart(2,'0')}{brightness.dataset.fallbackUsed ? ' · earlier fallback' : datasetOlder ? ' · historical model' : ''}</small>
          <small><a className="sky-credit" href="https://darkskysites.com" target="_blank" rel="noreferrer">Light Pollution Data by DarkSkySites.com</a></small>
          <details className="sky-model-details"><summary>What does this mean?</summary><small>{brightness.bortleClass != null ? 'Estimated Bortle '+brightness.bortleClass+' · ' : ''}{brightness.sqm != null ? brightness.sqm.toFixed(2)+' SQM (mag/arcsec²). ' : ''}Bortle 1 is darkest, 9 is brightest. Higher SQM means darker skies. This is a model, not a live measurement.</small><small>Quality: {brightness.quality.status}{qualityNotes ? ' · '+qualityNotes : ''}</small></details></> : <small>{brightnessStatus === 'limited' ? 'Provider limit reached. Try another time.' : brightnessStatus === 'loading' ? 'Checking the city skyglow model.' : 'No reliable model available. No estimate shown.'}</small>}
        </article>
      </div>
      <section id="photo-opportunities" className="sky-panel"><div className="sky-section-head"><IconTile name="camera"/><div><h3>Photo opportunities</h3><p>Calculated positions from this evening onwards. Visibility depends on weather.</p></div></div>
        {photos.length ? <div className="sky-rows">{photos.map(photo => <article className="sky-row" key={photo.id + photo.bestTime}><IconTile name={photo.kind==='moon'?'moon':'camera'}/><div><div className="sky-row-title"><strong>{photo.title}</strong><span><Glyph name="clock" size={14}/>{timeLabel(photo.bestTime)} · {photo.direction}</span></div><small>{photo.howTo}</small></div></article>)}</div> : <p className="sky-empty">No suitable target calculated.</p>}
        {forecast && <p className="sky-next"><Glyph name="clock" size={16}/>{forecast.days.slice(1).filter(day=>day.cloudCoverPct<40).slice(0,2).map(day=>day.date).join(' · ') || 'No clearer evening in this forecast'} {forecast.days.slice(1).some(day=>day.cloudCoverPct<40) && '· clearer forecast evenings'}</p>}
      </section>
      <section className="sky-panel"><div className="sky-section-head"><IconTile name="pin"/><div><h3>Plan a sky trip</h3><p>Known observing sites near your city; approximate straight-line distance, not route conditions.</p></div></div>{trips.length ? <div className="sky-rows">{trips.map(site => <article className="sky-row sky-trip" key={site.id}><IconTile name="pin"/><div><strong>{site.name}</strong><small>{Math.round(site.distanceKm)} km away</small></div><a className="sky-route" href={directionsUrl(site, city, 'transit')} target="_blank" rel="noreferrer">Plan route <Glyph name="arrow" size={16}/></a></article>)}</div> : <p className="sky-empty">No nearby site in the curated directory. Try another city.</p>}</section>
    </div>}
  </div>
}
createRoot(document.getElementById('sky-root')!).render(<SkyReview />)
