import { useEffect, useMemo } from 'react'
import { zonedWallTimeToUtc } from '../lib/eventTiming.mjs'
import { buildDailyObservingTargets } from '../lib/visiblePlanets'
import { eventFeedImage } from '../lib/feedImages'
import type { Equipment } from '../lib/feedEquipment'
import type { CurrentLocation } from '../lib/currentLocation'
import type { SkyEvent } from '../lib/db'
import { FeedCover } from './FeedCover'

function focusRank(kind: string, equipment: Equipment): number {
  if (equipment === 'eye') return kind === 'bright_star' ? 0 : 1
  if (equipment === 'binoculars') return kind === 'deep_sky' ? 0 : kind === 'bright_star' ? 1 : 2
  return kind === 'telescope_target' ? 0 : kind === 'deep_sky' ? 1 : 2
}

function kindsFor(equipment: Equipment): string[] {
  if (equipment === 'eye') return ['bright_star']
  if (equipment === 'binoculars') return ['deep_sky', 'bright_star']
  return ['telescope_target', 'deep_sky', 'bright_star']
}

export function DailyFocus({ city, equipment, onRecommendation, onOpenTarget, onShowMore }: {
  city: CurrentLocation
  equipment: Equipment
  onRecommendation?: (target: SkyEvent | null) => void
  onOpenTarget: (target: SkyEvent) => void
  onShowMore: () => void
}) {
  const startKey = new Intl.DateTimeFormat('en-CA', { timeZone: city.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const chosen = useMemo(() => {
    const [year, month, date] = startKey.split('-').map(Number)
    const start = city.timeZone ? zonedWallTimeToUtc(year, month, date, 12, 0, city.timeZone) : new Date(`${startKey}T12:00:00Z`)
    const allowed = kindsFor(equipment)
    return buildDailyObservingTargets(start, 1, city.lat, city.lon, city.timeZone)
      .filter(event => event.id.includes(startKey))
      .filter(event => allowed.includes(event.kind))
      .sort((a, b) => focusRank(a.kind, equipment) - focusRank(b.kind, equipment))[0] ?? null
  }, [startKey, city.lat, city.lon, city.timeZone, equipment])

  useEffect(() => { onRecommendation?.(chosen) }, [chosen, onRecommendation])

  return <section className="daily-focus" aria-label="Daily observing focus" data-component="daily-focus">
    {chosen && <FeedCover image={eventFeedImage(chosen)} className="news-cover focus-cover" eager />}
    <div className="daily-focus-body">
      <div className="briefing-heading"><h2>One thing to see</h2><span className="data-label">Tonight’s pick</span></div>
      {chosen ? <>
        <h3>{chosen.title}</h3><p>{chosen.description}</p>
        <div className="focus-actions"><button type="button" className="quiet-button" onClick={() => onOpenTarget(chosen)}>View target details</button><button type="button" className="text-button" onClick={onShowMore}>See more tonight <span aria-hidden="true">↓</span></button></div>
      </> : <><p>No suitable target is calculated for this gear and location tonight.</p><button type="button" className="text-button" onClick={onShowMore}>Explore tonight’s sky</button></>}
    </div>
  </section>
}
