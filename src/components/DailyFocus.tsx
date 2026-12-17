import { useEffect, useMemo } from 'react'
import { zonedWallTimeToUtc } from '../lib/eventTiming.mjs'
import { buildDailyObservingTargets } from '../lib/visiblePlanets'
import type { Equipment } from '../lib/feedEquipment'
import type { CurrentLocation } from '../lib/currentLocation'
import type { SkyEvent } from '../lib/db'
import { MobileIcon } from './mobile/MobileIcon'

function focusRank(kind: string, equipment: Equipment): number {
  if (equipment === 'eye') return kind === 'bright_star' ? 0 : 1
  if (equipment === 'binoculars') return kind === 'deep_sky' ? 0 : 1
  return kind === 'telescope_target' ? 0 : 1
}

export function DailyFocus({ city, equipment, onRecommendation, onOpenTarget, onShowMore, saved = false, pending = false, onToggleSave }: {
  city: CurrentLocation
  equipment: Equipment
  onRecommendation?: (target: SkyEvent | null) => void
  onOpenTarget: (target: SkyEvent) => void
  onShowMore: () => void
  saved?: boolean
  pending?: boolean
  onToggleSave?: () => void
}) {
  const startKey = new Intl.DateTimeFormat('en-CA', { timeZone: city.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const chosen = useMemo(() => {
    const [year, month, date] = startKey.split('-').map(Number)
    const start = city.timeZone ? zonedWallTimeToUtc(year, month, date, 12, 0, city.timeZone) : new Date(`${startKey}T12:00:00Z`)
    return buildDailyObservingTargets(start, 1, city.lat, city.lon, city.timeZone)
      .filter(event => event.id.includes(startKey))
      .filter(event => equipment === 'eye' ? event.kind === 'bright_star' : event.kind === (equipment === 'binoculars' ? 'deep_sky' : 'telescope_target') || event.kind === 'bright_star')
      .sort((a, b) => focusRank(a.kind, equipment) - focusRank(b.kind, equipment))[0] ?? null
  }, [startKey, city.lat, city.lon, city.timeZone, equipment])

  useEffect(() => { onRecommendation?.(chosen) }, [chosen, onRecommendation])

  return (
    <section className="daily-focus" aria-label="Daily observing focus" data-component="daily-focus">
      <div className="focus-rail" aria-hidden="true">
        <span className="focus-rail-number">01</span>
        <span className="focus-rail-line" />
      </div>
      <div className="focus-main">
        <div className="focus-heading">
          <div>
            <p className="eyebrow">Your first stop tonight</p>
            <h2>One thing to see</h2>
          </div>
          <span className="focus-pick-badge">Tonight’s pick</span>
        </div>
        {chosen ? (
          <>
            <h3>{chosen.title}</h3>
            <p className="focus-description">{chosen.description}</p>
            <div className="focus-actions">
              {onToggleSave && (
                <button
                  type="button"
                  className={`az-btn ${saved ? '' : 'az-btn-primary'} focus-plan-button`}
                  aria-pressed={saved}
                  aria-label={saved ? `Remove ${chosen.title} from your night plan` : `Add ${chosen.title} to your night plan`}
                  disabled={pending}
                  onClick={onToggleSave}
                >
                  <MobileIcon name={saved ? 'check' : 'plus'} size={16} />
                  {pending ? 'Saving…' : saved ? 'In your plan' : 'Add to plan'}
                </button>
              )}
              <button type="button" className="quiet-button" onClick={() => onOpenTarget(chosen)}>
                View target details
              </button>
              <button type="button" className="text-button focus-more-link" onClick={onShowMore}>
                See more tonight <span aria-hidden="true">↓</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="focus-description">No suitable target is calculated for this gear and location tonight.</p>
            <div className="focus-actions">
              <button type="button" className="text-button focus-more-link" onClick={onShowMore}>See more tonight <span aria-hidden="true">↓</span></button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
