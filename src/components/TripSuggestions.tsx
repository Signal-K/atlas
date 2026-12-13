import { useCallback, useEffect, useMemo, useState } from 'react'
import { bortleExplainer, directionsUrl, estimateLightPollution, formatTripDriveTime } from '../lib/darkSky'
import {
  deleteTripPlan,
  dateKeyForTimeZone,
  listTripPlans,
  saveTripPlan,
  type TravelModeId,
  type TripPlan,
} from '../lib/tripPlans'
import { planTripsOnLand, travelModeFor, TRAVEL_MODES, tripOptionSaveInput, type TripPlanOptions } from '../lib/tripTransport'
import { fetchJourneyTime, fetchTransitAvailability, type JourneyResult } from '../lib/tripJourney'
import { trackEvent } from '../lib/analytics'
import type { CurrentLocation } from '../lib/currentLocation'

interface TripSuggestionsProps {
  city: CurrentLocation
  entitled: boolean
  onUpgrade: () => void
}

const MAP_MODE = { cycling: 'bicycling', transit: 'transit', car: 'driving' } as const

function dateAfter(date: Date, days: number, timeZone?: string) {
  return dateKeyForTimeZone(new Date(date.getTime() + days * 86_400_000), timeZone)
}

export function TripSuggestions({ city, entitled, onUpgrade }: TripSuggestionsProps) {
  const [mode, setMode] = useState<TravelModeId>('car')
  const [selectedSiteId, setSelectedSiteId] = useState('')
  const [startDate, setStartDate] = useState(() => dateAfter(new Date(), 1, city.timeZone))
  const [endDate, setEndDate] = useState(() => dateAfter(new Date(), 1, city.timeZone))
  const [trips, setTrips] = useState<TripPlan[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [journey, setJourney] = useState<{ siteId: string; result: JourneyResult } | null>(null)
  const [journeyBusy, setJourneyBusy] = useState(false)
  const [transitAvailable, setTransitAvailable] = useState(false)

  const currentSky = useMemo(() => estimateLightPollution(city.lat, city.lon), [city.lat, city.lon])
  const [plan, setPlan] = useState<TripPlanOptions | null>(null)
  const selected = plan?.options.find((option) => option.site.id === selectedSiteId) ?? plan?.options[0]
  const modeInfo = travelModeFor(mode)

  const refreshTrips = useCallback(() => {
    if (!entitled) return
    void listTripPlans().then(setTrips).catch(() => setTrips([]))
  }, [entitled])

  useEffect(() => {
    refreshTrips()
    window.addEventListener('atlas:trip-plan-changed', refreshTrips)
    return () => window.removeEventListener('atlas:trip-plan-changed', refreshTrips)
  }, [refreshTrips])

  // Estimated open-country spots wait for the land check, so the list never
  // offers a point in the sea.
  useEffect(() => {
    let active = true
    setPlan(null)
    void planTripsOnLand(city.lat, city.lon, mode, 3).then((next) => {
      if (active) setPlan(next)
    })
    return () => { active = false }
  }, [city.lat, city.lon, mode])

  // Public transport times need a provider key on the server. Ask once, and
  // offer the check only when this deployment can answer it.
  useEffect(() => {
    let active = true
    void fetchTransitAvailability().then((ready) => {
      if (active) setTransitAvailable(ready)
    })
    return () => { active = false }
  }, [])

  if (!entitled) {
    return (
      <section className="trip-suggestions" aria-label="Plan a trip" data-component="trip-suggestions">
        <div className="briefing-heading"><h2>Plan a trip</h2><small>Sky Pass</small></div>
        <p>Find a darker sky near you, by bike, public transport or car, and save it to your plan.</p>
        <button type="button" className="quiet-button" onClick={onUpgrade}>Unlock with Sky Pass</button>
      </section>
    )
  }

  async function checkJourney() {
    if (!selected) return
    const siteId = selected.site.id
    setJourneyBusy(true)
    const result = await fetchJourneyTime(
      { lat: city.lat, lon: city.lon },
      { lat: selected.site.lat, lon: selected.site.lon },
    )
    setJourney({ siteId, result })
    setJourneyBusy(false)
    trackEvent('Dark-sky journey time checked', { site_id: siteId, available: result.ok })
  }

  async function saveTrip() {
    if (!selected || !plan) return
    setBusy(true)
    setMessage('')
    try {
      const trip = await saveTripPlan(
        tripOptionSaveInput(
          selected,
          { label: city.name, lat: city.lat, lon: city.lon, bortle: plan.origin.bortleClass, source: city.source },
          startDate,
          endDate,
          city.timeZone,
        ),
      )
      setTrips((current) => [...current, trip].sort((a, b) => a.startDate.localeCompare(b.startDate)))
      setMessage(`Saved ${selected.site.name} to your plan.`)
      trackEvent('Dark-sky trip saved', { site_id: selected.site.id, travel_mode: selected.mode, bortle_gain: selected.bortleGain })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save this trip. Try again.')
      trackEvent('Dark-sky trip save failed', { reason: error instanceof Error ? error.name : 'unknown' })
    } finally {
      setBusy(false)
    }
  }

  async function removeTrip(trip: TripPlan) {
    setBusy(true)
    setMessage('')
    try {
      await deleteTripPlan(trip.id)
      setTrips((current) => current.filter((row) => row.id !== trip.id))
      setMessage('Trip removed from your plan.')
    } catch {
      setMessage('Could not remove this trip. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="trip-suggestions" aria-label="Plan a trip" data-component="trip-suggestions">
      <div className="briefing-heading"><h2>Plan a trip</h2><small>Sky Pass</small></div>

      <div className="trip-sky-compare">
        <div>
          <small>Your sky now · {city.name}</small>
          <strong>{currentSky.skyQualityLabel} · Bortle {currentSky.bortleClass}</strong>
          <small>{currentSky.skyQualityScore}/5 on Atlas&rsquo;s sky scale</small>
        </div>
        {selected && (
          <div>
            <small>Sky at the dark spot</small>
            <strong>{selected.destinationSkyLabel} · Bortle {selected.destinationBortle}</strong>
            <small>{selected.destinationSkyScore}/5 · {selected.distanceKm.toFixed(0)} km away</small>
          </div>
        )}
      </div>
      <p className="data-note">{bortleExplainer(currentSky.bortleClass)}</p>

      <div className="trip-transport-tabs" role="group" aria-label="How will you travel?">
        {TRAVEL_MODES.map((option) => (
          <button
            type="button"
            key={option.id}
            aria-pressed={mode === option.id}
            onClick={() => {
              setMode(option.id)
              setSelectedSiteId('')
              setJourney(null)
              trackEvent('Dark-sky travel mode selected', { travel_mode: option.id })
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="data-note">
        Up to about {plan?.reachKm.toFixed(0) ?? 0} km. {modeInfo.note}
      </p>

      {plan && plan.options.length > 0 ? (
        <div className="trip-suggestion-list">
          {plan.options.map((option) => (
            <button
              type="button"
              key={option.site.id}
              className={`trip-suggestion${option.site.id === selected?.site.id ? ' is-selected' : ''}`}
              aria-pressed={option.site.id === selected?.site.id}
              onClick={() => {
                setSelectedSiteId(option.site.id)
                setJourney(null)
                trackEvent('Dark-sky trip option selected', {
                  site_id: option.site.id,
                  travel_mode: option.mode,
                  bortle_gain: option.bortleGain,
                })
              }}
            >
              <span>
                <strong>{option.site.name}</strong>
                <small>
                  {option.estimated ? 'Estimated spot · ' : ''}
                  {option.destinationSkyLabel} sky · Bortle {option.destinationBortle} · {option.bortleGain > 0
                    ? `${option.bortleGain} step${option.bortleGain === 1 ? '' : 's'} darker than home`
                    : 'no darker listed place in reach'}
                </small>
              </span>
              <span>{option.distanceKm.toFixed(0)} km · {formatTripDriveTime(option.travelMinutes)}</span>
            </button>
          ))}
        </div>
      ) : plan?.landUnconfirmed ? (
        <p role="status">
          Atlas could not check that the open-country spots are on land, so it will not offer them. Connect and try again.
        </p>
      ) : (
        <p role="status">
          No listed dark-sky place is within reach by {modeInfo.label.toLowerCase()} from here.
          {plan?.nearestBeyondReach
            ? ` The nearest is ${plan.nearestBeyondReach.site.name}, ${plan.nearestBeyondReach.distanceKm.toFixed(0)} km away.`
            : ''}{' '}
          Try another mode.
        </p>
      )}

      {plan && plan.skippedWater && !plan.landUnconfirmed ? (
        <p className="data-note">
          Skipped {plan.skippedWater} open-country spot{plan.skippedWater === 1 ? '' : 's'}: it is over water.
        </p>
      ) : null}

      {selected && (
        <div className="trip-plan-controls">
          <p>{selected.site.notes}</p>
          <dl>
            <div><dt>Sky change</dt><dd>{selected.bortleGain > 0
              ? `${selected.bortleGain} Bortle step${selected.bortleGain === 1 ? '' : 's'} darker than your sky`
              : 'No darker listed place inside this reach'}</dd></div>
            <div><dt>Estimate</dt><dd>{selected.distanceKm.toFixed(0)} km · {formatTripDriveTime(selected.travelMinutes)}</dd></div>
            <div><dt>Method</dt><dd>{modeInfo.label}</dd></div>
          </dl>
          <a
            className="text-button trip-maps-link"
            href={directionsUrl(selected.site, { lat: city.lat, lon: city.lon }, MAP_MODE[selected.mode])}
            target="_blank"
            rel="noreferrer"
          >
            Open route in Maps
          </a>
          {transitAvailable && (
            <div className="trip-journey">
              <button type="button" className="text-button" disabled={journeyBusy} onClick={() => void checkJourney()}>
                {journeyBusy ? 'Checking public transport…' : 'Check public transport time'}
              </button>
              {journey?.siteId === selected.site.id && (
                journey.result.ok ? (
                  <p className="data-note">
                    Public transport: {formatTripDriveTime(journey.result.minutes)}
                    {journey.result.transfers > 0 ? `, ${journey.result.transfers} change${journey.result.transfers === 1 ? '' : 's'}` : ', no changes'}
                    {journey.result.provider === 'google-routes' ? ' · Google Routes' : ''}
                  </p>
                ) : (
                  <p className="data-note">
                    {journey.result.reason === 'not_configured'
                      ? 'Public transport times are not configured on this deployment. The estimate above still applies.'
                      : 'Could not fetch a public transport time. The estimate above still applies.'}
                  </p>
                )
              )}
            </div>
          )}
          <div className="trip-date-fields">
            <label>First night<input type="date" value={startDate} min={dateAfter(new Date(), 0, city.timeZone)} onChange={(event) => { setStartDate(event.target.value); if (event.target.value > endDate) setEndDate(event.target.value) }} /></label>
            <label>Last night<input type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          </div>
          <button type="button" className="quiet-button" disabled={busy} onClick={() => void saveTrip()}>
            {busy ? 'Saving…' : 'Save this trip to my plan'}
          </button>
        </div>
      )}

      <section className="trip-saved" aria-label="Your saved trips">
        <h3>Your plan</h3>
        {trips.length === 0 ? (
          <p className="data-note">No trips saved yet. Save one above and the feed will use its location on those dates.</p>
        ) : (
          <ul className="trip-saved-list">
            {trips.map((trip) => (
              <li key={trip.id}>
                <span>
                  <strong>{trip.legs[0]?.cityName ?? 'Saved trip'}</strong>
                  <small>
                    {trip.startDate}{trip.endDate !== trip.startDate ? ` to ${trip.endDate}` : ''}
                    {trip.travelMode ? ` · ${travelModeFor(trip.travelMode).label}` : ''}
                    {trip.origin?.bortle != null && trip.origin.destinationBortle != null
                      ? ` · Bortle ${trip.origin.bortle} → ${trip.origin.destinationBortle}`
                      : ''}
                  </small>
                </span>
                <button type="button" className="text-button" disabled={busy} onClick={() => void removeTrip(trip)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {message && <p role="status" className="workspace-message">{message}</p>}
    </section>
  )
}
