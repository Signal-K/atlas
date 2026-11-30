import { useMemo, useState } from 'react'
import { buildPhotoTargets, type PhotoGear } from '../lib/photoPlanner'
import type { CurrentLocation } from '../lib/currentLocation'
import type { TonightPlan } from '../lib/tonightTargets'

const GEAR: { value: PhotoGear; label: string }[] = [
  { value: 'phone', label: 'Phone' },
  { value: 'phone_scope', label: 'Phone + scope' },
  { value: 'smart_scope', label: 'Seestar / Dwarf' },
]

export function PhotoPlanner({ city, plan }: { city: CurrentLocation; plan: TonightPlan }) {
  const [gear, setGear] = useState<PhotoGear>(() => {
    const stored = localStorage.getItem('atlas-photo-planner-gear')
    return stored === 'phone_scope' || stored === 'smart_scope' ? stored : 'phone'
  })
  const targets = useMemo(() => buildPhotoTargets(city.lat, city.lon, new Date(), city.timeZone ?? plan.timeZone, gear, plan.moonIlluminationPct), [city.lat, city.lon, city.timeZone, gear, plan.timeZone, plan.moonIlluminationPct])
  const verdict = !plan.weatherAvailable ? 'Forecast unavailable' : targets.length === 0 || plan.rating === 'skip' || plan.rating === 'poor' ? 'No-go' : plan.rating === 'maybe' ? 'Maybe' : 'Go'
  const clock = (value: string) => new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone ?? plan.timeZone })
  return <section className="photo-planner" aria-label="Tonight’s photo planner">
    <div className="briefing-heading"><h3>What to photograph tonight</h3><small>{city.name}</small></div>
    <p className="planner-intro">Choose your gear for a short list of targets above your horizon tonight.</p>
    <div className="planner-gear" role="group" aria-label="Photography gear">{GEAR.map(option => <button type="button" key={option.value} aria-pressed={gear === option.value} onClick={() => { setGear(option.value); localStorage.setItem('atlas-photo-planner-gear', option.value) }}>{option.label}</button>)}</div>
    <p className="planner-verdict"><strong>{verdict}</strong> · {plan.weatherAvailable ? `${targets.length === 0 ? 'No suitable targets in the remaining dark hours. ' : ''}${plan.reasons.join('. ')}` : 'Check clouds before heading out; the forecast could not be loaded.'}</p>
    <p className="data-note">Moon {Math.round(plan.moonIlluminationPct)}% illuminated. Moonlight and city lights can wash out faint targets. Times are approximate and local to {city.name}.</p>
    <div className="planner-targets">{targets.map((target, index) => <details className="planner-target" key={target.id}><summary><span><small>{index + 1} · {target.kind.replaceAll('_', ' ')}</small><strong>{target.title}</strong></span><span>{clock(target.bestTime)} · {target.direction}{target.altitude != null ? ` · ${Math.round(target.altitude)}° up` : ''}</span></summary><p>{target.reason}</p><h4>How to shoot it</h4><p>{target.howTo}</p></details>)}</div>
    {targets.length === 0 && <p className="data-note">No suitable targets found in the remaining dark hours. Try again on another night.</p>}
    <p className="data-note">Positions assume an unobstructed horizon; clouds and local light pollution can hide a target. Never point unfiltered optics at the Sun.</p>
  </section>
}
