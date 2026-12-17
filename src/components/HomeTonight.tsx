import { useMemo, type ReactNode, type RefObject } from 'react'
import { FeedBriefing } from './FeedBriefing'
import { DailyFocus } from './DailyFocus'
import { ObservingHabit } from './ObservingHabit'
import { FeedMoreTonight } from './FeedMoreTonight'
import { SkyNavigationGuide } from './SkyNavigationGuide'
import { MeteorShowerFeedCard } from './MeteorShowers'
import { TripSuggestions } from './TripSuggestions'
import { MobileIcon } from './mobile/MobileIcon'
import type { ObservationLogEntry, SkyEvent, StreakState } from '../lib/db'
import type { CurrentLocation } from '../lib/currentLocation'
import { EQUIPMENT_OPTIONS, matchesEquipment, type Equipment } from '../lib/feedEquipment'
import type { TonightSnapshot } from '../lib/useTonightPlan'
import { canonicalTargetKey, mergePlanEvents } from '../lib/tonightEvents'
import { categoryForKind } from '../lib/eventCategories'
import { KIND_LABELS } from '../widgets/EventRow'

function clock(value: string, timeZone?: string): string {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  })
}

function shortDescription(event: SkyEvent): string {
  const text = (event.description || event.content || '').replace(/\s+/g, ' ').trim()
  return text.length > 132 ? `${text.slice(0, 129).trim()}…` : text
}

export interface HomeTonightProps {
  city: CurrentLocation
  equipment: Equipment
  onChooseGear: (next: Equipment) => void
  tonight: TonightSnapshot
  featuredTarget: SkyEvent | null
  onRecommendation: (target: SkyEvent | null) => void
  events: SkyEvent[]
  loading: boolean
  saved: ReadonlySet<string>
  pending: string | null
  preferredValues: string[]
  query: string
  savedTargetsBlock?: ReactNode
  onOpenDetails: (event: SkyEvent) => void
  onToggleSave: (event: SkyEvent) => void
  feedMoreOpen: boolean
  feedMoreRef: RefObject<HTMLDetailsElement | null>
  onFeedMoreToggle: (open: boolean) => void
  onRevealMore: () => void
  onOpenPlan: () => void
  onLogNight: (targetName?: string) => void
  entries: ObservationLogEntry[]
  streak: StreakState | undefined
  justLogged: boolean
  onOpenShower: (id: string) => void
  onUpgrade: () => void
  entitled: boolean
  categoryLabel?: string
}

export function HomeTonight(props: HomeTonightProps) {
  const {
    city, equipment, onChooseGear, tonight, featuredTarget, onRecommendation, events, loading,
    saved, pending, preferredValues, query, savedTargetsBlock, onOpenDetails,
    onToggleSave, feedMoreOpen, feedMoreRef, onFeedMoreToggle, onRevealMore, onOpenPlan, onLogNight,
    entries, streak, justLogged, onOpenShower, onUpgrade, entitled, categoryLabel,
  } = props

  const shortlist = useMemo(() => {
    const merged = mergePlanEvents(events, tonight.plan).filter((event) => matchesEquipment(event.kind, equipment))
    const rankedIds = new Map((tonight.plan?.targets ?? []).map((target, index) => [target.eventId, index]))
    merged.sort((a, b) => {
      const aRank = rankedIds.get(a.id) ?? 100
      const bRank = rankedIds.get(b.id) ?? 100
      if (aRank !== bRank) return aRank - bRank
      return a.startsAt.localeCompare(b.startsAt)
    })
    const featuredTitle = canonicalTargetKey(featuredTarget?.title ?? '')
    const featuredTargetKey = canonicalTargetKey(featuredTarget?.target ?? '')
    const seen = new Set<string>()
    const result: SkyEvent[] = []
    for (const event of merged) {
      if (featuredTarget && event.id === featuredTarget.id) continue
      const titleKey = canonicalTargetKey(event.title)
      const targetKey = canonicalTargetKey(event.target)
      if ((featuredTitle && titleKey === featuredTitle) || (featuredTargetKey && targetKey === featuredTargetKey && event.kind === featuredTarget?.kind)) continue
      if (seen.has(titleKey) || seen.has(targetKey)) continue
      seen.add(titleKey)
      seen.add(targetKey)
      result.push(event)
      if (result.length >= 4) break
    }
    return result
  }, [events, tonight.plan, equipment, featuredTarget])

  const directionFor = (eventId: string): string | null => {
    const target = tonight.plan?.targets.find((item) => item.eventId === eventId)
    if (!target?.direction) return null
    return `${Math.round(target.direction.altitudeDeg)}° up · ${target.direction.compassLabel}`
  }

  return (
    <div className="home-tonight">
      <FeedBriefing
        city={city}
        catalogueKey={events.map((event) => `${event.id}:${event.updatedAt}`).join('|')}
        equipment={equipment}
        snapshot={tonight}
        heading={categoryLabel}
        savedCount={saved.size}
        onPlan={onOpenPlan}
        onLog={() => onLogNight()}
      />

      <ObservingHabit entries={entries} streak={streak} onLog={() => onLogNight()} justLogged={justLogged} />

      <section className="gear-panel" aria-label="Observing gear">
        <div className="gear-copy">
          <p className="eyebrow">What are you using?</p>
          <p>Targets tune to your gear.</p>
        </div>
        <div className="equipment-filter" role="group" aria-label="Your gear">
          {EQUIPMENT_OPTIONS.map(({ value, label }) => (
            <button type="button" key={value} aria-pressed={equipment === value} onClick={() => onChooseGear(value)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <DailyFocus
        city={city}
        equipment={equipment}
        onRecommendation={onRecommendation}
        onOpenTarget={onOpenDetails}
        onShowMore={onRevealMore}
        saved={Boolean(featuredTarget && saved.has(featuredTarget.id))}
        pending={Boolean(featuredTarget && pending === featuredTarget.id)}
        onToggleSave={featuredTarget ? () => onToggleSave(featuredTarget) : undefined}
      />

      <section className="target-shortlist" id="tonight-targets" aria-label="More to see tonight">
        <header className="section-heading">
          <div>
            <p className="eyebrow">Keep looking</p>
            <h2>More to see tonight</h2>
          </div>
          <button type="button" className="text-button" onClick={onRevealMore}>
            Full list <span aria-hidden="true">↓</span>
          </button>
        </header>

        {(loading || tonight.loading) && shortlist.length === 0 ? (
          <div className="target-skeleton" role="status" aria-label="Finding targets above your horizon">
            <span /><span /><span />
          </div>
        ) : shortlist.length > 0 ? (
          <ol className="target-list">
            {shortlist.map((event, index) => {
              const isSaved = saved.has(event.id)
              const direction = directionFor(event.id)
              return (
                <li className={`target-row${isSaved ? ' is-saved' : ''}`} key={`${event.id}:${event.startsAt}`}>
                  <span className="target-index" aria-hidden="true">{String(index + 2).padStart(2, '0')}</span>
                  <div className="target-row-main">
                    <p className="target-kicker">
                      {categoryForKind(event.kind)?.label ?? KIND_LABELS[event.kind] ?? 'Tonight’s sky'}
                      {direction && <span> · {direction}</span>}
                    </p>
                    <h3>{event.title}</h3>
                    <p className="target-description">{shortDescription(event)}</p>
                    <div className="target-row-foot">
                      <span className="target-time">
                        <MobileIcon name="moon" size={14} />
                        Best around {clock(event.startsAt, city.timeZone)}
                      </span>
                      <div className="target-row-actions">
                        <button
                          type="button"
                          className="text-button"
                          aria-label={`View details for ${event.title}`}
                          onClick={() => onOpenDetails(event)}
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          className={`target-plan-toggle${isSaved ? ' is-saved' : ''}`}
                          aria-pressed={isSaved}
                          aria-label={isSaved ? `Remove ${event.title} from your night plan` : `Add ${event.title} to your night plan`}
                          disabled={pending !== null}
                          onClick={() => onToggleSave(event)}
                        >
                          <MobileIcon name={isSaved ? 'check' : 'plus'} size={15} />
                          <span>{pending === event.id ? 'Saving…' : isSaved ? 'Saved' : 'Add to plan'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="empty-state">No more calculated targets for this gear tonight. Open the full list for upcoming events and guides.</p>
        )}
      </section>

      {savedTargetsBlock}

      <details
        ref={feedMoreRef}
        className="feed-more"
        id="feed-more"
        open={feedMoreOpen || Boolean(query)}
        onToggle={(event) => onFeedMoreToggle(event.currentTarget.open)}
      >
        <summary>
          <span className="feed-more-label">
            <strong>More targets and events</strong>
            <small>Explore the rest of tonight’s sky</small>
          </span>
          <span className="feed-more-side">
            {loading ? 'Loading…' : 'Full list'}
            <span className="feed-more-chevron" aria-hidden="true">⌄</span>
          </span>
        </summary>
        {(feedMoreOpen || Boolean(query)) && (
          <div className="feed-more-body">
            <FeedMoreTonight
              city={city}
              equipment={equipment}
              events={events}
              featuredTarget={featuredTarget}
              preferredValues={preferredValues}
              query={query}
              saved={new Set(saved)}
              pending={pending}
              onOpen={(event) => onOpenDetails(event)}
              onToggleSave={(event) => onToggleSave(event)}
            />
            <MeteorShowerFeedCard place={city} onOpen={onOpenShower} />
            <SkyNavigationGuide />
            <TripSuggestions city={city} entitled={entitled} onUpgrade={onUpgrade} />
          </div>
        )}
      </details>
    </div>
  )
}
