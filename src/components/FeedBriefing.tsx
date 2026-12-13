import { useEffect, useState } from 'react'
import { getTonightPlan, type TonightPlan } from '../lib/tonightTargets'
import { fetchViewingForecast, type ViewingForecast } from '../lib/weather'
import { tonightRatingLabel, tonightRatingScore } from '../lib/tonightScore'
import type { CurrentLocation } from '../lib/currentLocation'
import { PhotoPlanner } from './PhotoPlanner'
import type { Equipment } from '../lib/feedEquipment'

export function FeedBriefing({ city, catalogueKey, equipment = 'small' }: { city: CurrentLocation; catalogueKey: string; equipment?: Equipment }) {
  const [plan, setPlan] = useState<TonightPlan | null>(null)
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    setLoading(true)
    setPlan(null)
    setForecast(null)
    const now = new Date()
    void (async () => {
      const weather = await fetchViewingForecast(city.lat, city.lon, 7).catch(() => ({ days: [], timeZone: city.timeZone }))
      if (!active) return
      setForecast(weather)
      try {
        const tonight = await getTonightPlan(city.lat, city.lon, now, city.timeZone, weather)
        if (active) setPlan(tonight)
      } finally { if (active) setLoading(false) }
    })().catch(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [city.lat, city.lon, city.timeZone, catalogueKey])
  const clock = (value: string | null | undefined) => value ? new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone }) : '—'
  const verdict = loading ? '…' : plan?.weatherAvailable ? tonightRatingLabel(plan.rating) : 'Weather unavailable'
  return <section className="feed-briefing" aria-label="Tonight's sky" data-component="feed-briefing">
    <section className="briefing-verdict" aria-label="Tonight's scorecard">
      <p className="verdict-text"><strong>{verdict}</strong>{plan?.weatherAvailable && <span>{tonightRatingScore(plan.rating)}<small>/5</small></span>}</p>
      <dl>
        <div><dt>Cloud</dt><dd>{plan?.todayAdvisory ? `${Math.round(plan.todayAdvisory.cloudCoverPct)}%` : '—'}</dd></div>
        <div><dt>Rain</dt><dd>{plan?.todayAdvisory ? `${Math.round(plan.todayAdvisory.precipitationChancePct)}%` : '—'}</dd></div>
        <div><dt>Moon</dt><dd>{plan ? `${Math.round(plan.moonIlluminationPct)}%` : '—'}</dd></div>
        <div><dt>Sunset</dt><dd>{clock(plan?.darknessWindow.sunsetAt)}</dd></div>
        <div><dt>Dark</dt><dd>{clock(plan?.darknessWindow.astronomicalDuskAt)}</dd></div>
        <div><dt>Dawn</dt><dd>{clock(plan?.darknessWindow.astronomicalDawnAt)}</dd></div>
      </dl>
      {plan?.weatherAvailable && plan.reasons[0] && <p className="briefing-note">{plan.reasons[0]}</p>}
      {plan && !plan.darknessWindow.astronomicalDuskAt && <p className="briefing-note">No full darkness tonight.</p>}
    </section>
    <details className="flat-disclosure"><summary>Seven-night forecast</summary>
      <section className="forecast-section" aria-label="Seven-night forecast">
        {forecast?.days.length ? <div className="forecast-strip">{forecast.days.map(day => <div className="forecast-day" key={day.date}><time dateTime={day.date}>{new Date(`${day.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}</time><span className="weather-symbol" aria-hidden="true">{day.cloudCoverPct < 30 ? '☾' : day.cloudCoverPct < 70 ? '◐' : '☁'}</span><strong>{Math.round(day.cloudCoverPct)}%</strong><span className="cloud-track"><i style={{ width: `${Math.max(0, Math.min(100, day.cloudCoverPct))}%` }} /></span><small>{Math.round(day.precipitationChancePct)}% rain</small></div>)}</div> : <p className="briefing-note" role="status">{loading ? 'Fetching the forecast…' : 'Open-Meteo is unavailable.'}</p>}
      </section>
    </details>
    <details className="flat-disclosure"><summary>Photo ideas</summary>{plan && <PhotoPlanner city={city} plan={plan} equipment={equipment} />}</details>
    <p className="source-credit">Weather: Open-Meteo · Sky: Astronomy Engine</p>
  </section>
}
