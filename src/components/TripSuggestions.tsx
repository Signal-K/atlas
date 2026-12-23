import { useEffect, useMemo, useState } from 'react'
import { estimateLightPollution, rankLowerLightPollutionSites } from '../lib/darkSky'
import { getActiveTripPlan, dateKeyForTimeZone, saveTripPlan, type TripPlan } from '../lib/tripPlans'
import { saveTripSuggestion, selectTripSuggestions, tripSuggestionSkyLabel } from '../lib/tripSuggestions'
import { moonIlluminationPctAt } from '../lib/moonPhase'
import { fetchViewingForecast, type ViewingForecast } from '../lib/weather'
import { trackEvent } from '../lib/analytics'
import type { CurrentLocation } from '../lib/currentLocation'

interface TripSuggestionsProps {
  city: CurrentLocation
  entitled: boolean
  onUpgrade: () => void
}

function dateAfter(date: Date, days: number, timeZone?: string) {
  const key = dateKeyForTimeZone(new Date(date.getTime() + days * 86_400_000), timeZone)
  return key
}

export function TripSuggestions({ city, entitled, onUpgrade }: TripSuggestionsProps) {
  const suggestions = useMemo(() => selectTripSuggestions(rankLowerLightPollutionSites(city.lat, city.lon, 20)), [city.lat, city.lon])
  const currentSky = useMemo(() => estimateLightPollution(city.lat, city.lon), [city.lat, city.lon])
  const [selectedId, setSelectedId] = useState('')
  const [startDate, setStartDate] = useState(() => dateAfter(new Date(), 1, city.timeZone))
  const [endDate, setEndDate] = useState(() => dateAfter(new Date(), 1, city.timeZone))
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [activeTrip, setActiveTrip] = useState<TripPlan | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = suggestions.find(site => site.id === selectedId) ?? suggestions[0]

  useEffect(() => {
    if (!selected || !entitled) return
    let active = true
    setForecast(null)
    void fetchViewingForecast(selected.lat, selected.lon, 14).then(result => {
      if (active) setForecast(result)
    }).catch(() => { if (active) setForecast({ days: [], timeZone: undefined }) })
    return () => { active = false }
  }, [selected, entitled])

  useEffect(() => {
    if (!entitled) return
    let active = true
    void getActiveTripPlan().then(trip => { if (active) setActiveTrip(trip) })
    return () => { active = false }
  }, [entitled])

  const forecastDay = forecast?.days.find(day => day.date === startDate)
  const moonPct = selected ? moonIlluminationPctAt(new Date(`${startDate}T12:00:00Z`)) : null

  async function saveSuggestion() {
    if (!selected) return
    if (activeTrip && !window.confirm('Saving this suggestion will replace your current trip plan. Continue?')) return
    setBusy(true)
    setMessage('')
    try {
      const trip = await saveTripSuggestion(selected, startDate, endDate, city.timeZone, saveTripPlan)
      setActiveTrip(trip)
      setMessage(`Trip plan saved for ${selected.name}.`)
      trackEvent('Dark-sky trip suggestion saved', { site_id: selected.id, sky_quality: selected.bortleClass })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save this trip plan. Try again.')
      trackEvent('Dark-sky trip suggestion save failed', { reason: error instanceof Error ? error.name : 'unknown' })
    } finally { setBusy(false) }
  }

  return <section className="trip-suggestions" aria-label="Dark-sky trip suggestions" data-component="trip-suggestions">
    <div className="briefing-heading"><h2>Plan a darker-sky night</h2><small>Sky Pass</small></div>
    {!entitled ? <><p>Find nearby places with darker skies than {city.name} and plan a night around your location.</p><button type="button" className="quiet-button" onClick={onUpgrade}>Unlock with Sky Pass</button></> : <>
      <p>Suggestions use a curated list of dark-sky places, ranked by estimated improvement over {city.name} and then by straight-line proximity.</p>
      <p className="data-note">Your current sky is estimated as {currentSky.skyQualityLabel.toLowerCase()} ({currentSky.confidence === 'curated-site' ? 'near a listed dark-sky site' : 'based on distance from a city'}). Distances are straight-line estimates, not driving routes or travel times.</p>
      {suggestions.length ? <div className="trip-suggestion-list">{suggestions.map(site => <button type="button" key={site.id} className={`trip-suggestion${site.id === selected?.id ? ' is-selected' : ''}`} aria-pressed={site.id === selected?.id} onClick={() => { setSelectedId(site.id); trackEvent('Dark-sky trip suggestion selected', { site_id: site.id, sky_quality: site.bortleClass }) }}>
        <span><strong>{site.name}</strong><small>{tripSuggestionSkyLabel(site.bortleClass)} sky · Bortle {site.bortleClass}</small></span><span>{Math.round(site.distanceKm)} km away</span>
      </button>)}</div> : <p role="status">No curated dark-sky locations are within the quick-trip search radius of this location.</p>}
      {selected && <div className="trip-plan-controls">
        <p>{selected.notes}</p>
        <dl><div><dt>Sky contrast</dt><dd>{selected.lightPollutionDelta && selected.lightPollutionDelta > 0 ? `${selected.lightPollutionDelta} Bortle steps darker than your estimate` : 'Closest listed sky-quality match'}</dd></div><div><dt>Outlook</dt><dd>{forecastDay ? `${Math.round(forecastDay.cloudCoverPct)}% cloud · ${Math.round(forecastDay.precipitationChancePct)}% rain` : forecast ? 'Forecast unavailable for this date' : 'Loading forecast…'} · Moon about {moonPct}% lit</dd></div></dl>
        <div className="trip-date-fields"><label>First night<input type="date" value={startDate} min={dateAfter(new Date(), 0, city.timeZone)} onChange={event => { setStartDate(event.target.value); if (event.target.value > endDate) setEndDate(event.target.value) }} /></label><label>Last night<input type="date" value={endDate} min={startDate} onChange={event => setEndDate(event.target.value)} /></label></div>
        <button type="button" className="quiet-button" disabled={busy} onClick={() => void saveSuggestion()}>{busy ? 'Saving…' : activeTrip ? 'Replace trip plan with this stay' : 'Add this stay to my trip plan'}</button>
      </div>}
      {activeTrip && <p className="data-note">Current plan: {activeTrip.legs.length} {activeTrip.legs.length === 1 ? 'stay' : 'stays'}, {activeTrip.startDate} to {activeTrip.endDate}.</p>}
      {message && <p role="status" className="workspace-message">{message}</p>}
    </>}
  </section>
}
