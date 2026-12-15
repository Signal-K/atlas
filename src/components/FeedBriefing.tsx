import { lazy, Suspense, useEffect, useState } from 'react'
import { getTonightPlan, type TonightPlan } from '../lib/tonightTargets'
import { fetchViewingForecast, type ViewingForecast } from '../lib/weather'
import { tonightRatingLabel, tonightRatingScore } from '../lib/tonightScore'
import type { CurrentLocation } from '../lib/currentLocation'
import type { Equipment } from '../lib/feedEquipment'

const PhotoPlanner = lazy(() => import('./PhotoPlanner').then(module => ({ default: module.PhotoPlanner })))

export function FeedBriefing({ city, catalogueKey, equipment = 'telescope' }: { city: CurrentLocation; catalogueKey: string; equipment?: Equipment }) {
  const [plan, setPlan] = useState<TonightPlan | null>(null)
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [loadedForecastKey, setLoadedForecastKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [photoOpen, setPhotoOpen] = useState(false)
  const requestKey = `${city.lat}:${city.lon}:${city.timeZone ?? ''}:${attempt}`

  // Weather is fetched once per location/refresh. Pulling the event catalogue
  // later only recalculates the plan; it must not fire a second Open-Meteo
  // request for the same sky.
  useEffect(() => {
    let active = true
    setLoading(true)
    setPlan(null)
    setForecast(null)
    setLoadedForecastKey(null)
    void fetchViewingForecast(city.lat, city.lon, 7)
      .catch(() => ({ days: [], timeZone: city.timeZone }))
      .then(weather => {
        if (!active) return
        setForecast(weather)
        setLoadedForecastKey(requestKey)
      })
    return () => { active = false }
  }, [city.lat, city.lon, city.timeZone, attempt, requestKey])

  useEffect(() => {
    if (!forecast || !loadedForecastKey || loadedForecastKey !== requestKey) return
    let active = true
    setLoading(true)
    const now = new Date()
    void getTonightPlan(city.lat, city.lon, now, city.timeZone, forecast)
      .then(tonight => { if (active) setPlan(tonight) })
      .catch(() => { if (active) setPlan(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [forecast, loadedForecastKey, requestKey, catalogueKey, city.lat, city.lon, city.timeZone])

  const clock = (value: string | null | undefined) => value ? new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone }) : '—'
  return <section className="feed-briefing" aria-label="Tonight's sky" aria-busy={loading} data-component="feed-briefing">
    <div className="briefing-heading"><h2>Tonight’s sky</h2><button type="button" className="text-button" onClick={() => setAttempt(value => value + 1)} disabled={loading}>{loading ? 'Updating…' : 'Refresh'}</button></div>
    <div className="briefing-overview">
      <section className="sky-scorecard" aria-label="Tonight's scorecard"><span className="data-label">Observing conditions</span><div className="sky-verdict"><strong>{loading ? '…' : plan?.weatherAvailable ? tonightRatingLabel(plan.rating) : 'Weather unavailable'}</strong>{plan?.weatherAvailable && !loading && <span>{tonightRatingScore(plan.rating)}<small>/5</small></span>}</div><dl className="sky-metrics"><div><dt>Cloud</dt><dd>{loading ? '—' : plan?.todayAdvisory ? `${Math.round(plan.todayAdvisory.cloudCoverPct)}%` : '—'}</dd></div><div><dt>Rain</dt><dd>{loading ? '—' : plan?.todayAdvisory ? `${Math.round(plan.todayAdvisory.precipitationChancePct)}%` : '—'}</dd></div><div><dt>Moon lit</dt><dd>{plan ? `${Math.round(plan.moonIlluminationPct)}%` : '—'}</dd></div></dl>{plan?.weatherAvailable && plan.reasons[0] && <p className="score-reason">{plan.reasons[0]}</p>}</section>
      <section className="night-window" aria-label="Night timeline"><span className="data-label">When to go out</span><dl><div><dt>Sunset</dt><dd>{clock(plan?.darknessWindow.sunsetAt)}</dd></div><div><dt>Fully dark</dt><dd>{clock(plan?.darknessWindow.astronomicalDuskAt)}</dd></div><div><dt>Dawn</dt><dd>{clock(plan?.darknessWindow.astronomicalDawnAt)}</dd></div></dl>{plan && !plan.darknessWindow.astronomicalDuskAt && <p className="data-note">No full astronomical darkness at this location tonight.</p>}</section>
    </div>
    <details className="forecast-disclosure"><summary>Seven-night forecast</summary><section className="forecast-section" aria-label="Seven-night forecast"><div className="briefing-heading"><h3>Cloud and rain</h3></div>{forecast?.days.length ? <div className="forecast-strip">{forecast.days.map(day => <div className="forecast-day" key={day.date}><time dateTime={day.date}>{new Date(`${day.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}</time><span className="weather-symbol" aria-hidden="true">{day.cloudCoverPct < 30 ? '☾' : day.cloudCoverPct < 70 ? '◐' : '☁'}</span><strong>{Math.round(day.cloudCoverPct)}%</strong><span className="cloud-track"><i style={{ width: `${Math.max(0, Math.min(100, day.cloudCoverPct))}%` }} /></span><small>{Math.round(day.precipitationChancePct)}% rain</small></div>)}</div> : <p className="data-note" role="status">{loading ? 'Fetching the night forecast…' : 'Open-Meteo is unavailable. Forecast values are not estimated.'}</p>}</section></details>
    <details className="photo-planner-disclosure" onToggle={event => setPhotoOpen(event.currentTarget.open)}>
      <summary>Photo ideas</summary>
      {photoOpen && (plan
        ? <Suspense fallback={<p className="data-note" role="status">Loading photo ideas…</p>}><PhotoPlanner city={city} plan={plan} equipment={equipment} /></Suspense>
        : <p className="data-note" role="status">{loading ? 'Checking tonight’s photo conditions…' : 'Photo ideas will appear when tonight’s sky data is available.'}</p>)}
    </details>
    <p className="source-credit">Weather: Open-Meteo · Moon, darkness and positions: Astronomy Engine · Targets: Atlas sky catalogue</p>
  </section>
}
