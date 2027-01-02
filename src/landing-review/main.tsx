import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { cityLabel, type City } from '../lib/cities'
import { LocationSearchInput } from '../components/LocationSearchInput'
import { fetchViewingForecast, localDateKey, type ViewingForecast } from '../lib/weather'
import { moonIlluminationPctAt, moonPhaseNameAt } from '../lib/moonPhase'
import { buildPhotoTargets } from '../lib/photoPlanner'
import { directionsUrl, rankDarkSkySites } from '../lib/darkSky'
import { zonedWallTimeToUtc } from '../lib/timeZone'
import './review.css'

function SkyReview() {
  const [query, setQuery] = useState('')
  const [city, setCity] = useState<City | null>(null)
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [status, setStatus] = useState<'idle'|'loading'|'ready'|'error'>('idle')
  const [retry, setRetry] = useState(0)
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
  const advice = tonight ? tonight.cloudCoverPct >= 70 || tonight.precipitationChancePct >= 50 ? 'Stay in and plan your next observation.' : tonight.cloudCoverPct >= 30 ? 'Look for a break in the clouds.' : 'Worth stepping outside tonight.' : 'Choose a city to find your sky.'
  return <div className="sky-review">
    <div className="sky-header"><div><p className="kicker">Your sky tonight</p><h2>{city ? city.name : 'Start where you are.'}</h2><p>{city && localDate ? new Intl.DateTimeFormat(undefined, {timeZone: zone, weekday: "long", month: "long", day: "numeric"}).format(eveningStart!) + " evening" : "Search a city for real sky conditions."}</p></div><label htmlFor="sky-city">Town or city<LocationSearchInput id="sky-city" value={query} onChange={setQuery} onSelect={place => { setForecast(null); setStatus('loading'); setCity(place); setQuery(cityLabel(place)) }} /></label></div>
    {city && <div aria-live="polite">
      <p className="sky-advice">{status === 'loading' ? 'Checking the forecast…' : status === 'error' ? 'Forecast unavailable. Check again before heading outside.' : tonight ? advice : 'No forecast available for this evening.'}</p>
      {(status === 'error' || (status === 'ready' && !tonight)) && <button onClick={() => setRetry(value => value + 1)}>Retry forecast</button>}
      <div className="sky-widgets">
        <article><span>Clouds</span><strong>{tonight ? Math.round(tonight.cloudCoverPct) + '%' : '—'}</strong><small>18:00–06:00 local mean · Open-Meteo</small></article>
        <article><span>Moon tonight</span><strong>{moon === null ? '—' : Math.round(moon) + '%'}</strong><small>{moonTime === null ? 'Location timezone unavailable' : moonPhaseNameAt(moonTime) + ' · illuminated at 23:00 local'}</small></article>
        <article><span>Light pollution</span><strong>Not measured</strong><small>No verified local measurement available.</small></article>
      </div>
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
