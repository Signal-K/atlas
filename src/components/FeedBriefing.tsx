import type { CurrentLocation } from '../lib/currentLocation'
import type { Equipment } from '../lib/feedEquipment'
import { useTonightPlan, type TonightSnapshot } from '../lib/useTonightPlan'
import { tonightRatingLabel, tonightRatingScore } from '../lib/tonightScore'
import type { TonightPlan } from '../lib/tonightTargets'
import { PhotoPlanner } from './PhotoPlanner'
import { MobileIcon } from './mobile/MobileIcon'

const SCORE_RADIUS = 34
const SCORE_CIRCUMFERENCE = 2 * Math.PI * SCORE_RADIUS

function shortPlace(name: string): string {
  return name.split(',')[0] || name
}

function verdictHeadline(plan: TonightPlan | null, loading: boolean): string {
  if (loading) return 'Reading tonight’s sky…'
  if (!plan) return 'Tonight’s briefing is unavailable.'
  if (!plan.weatherAvailable) return 'Check the sky before you go.'
  switch (plan.rating) {
    case 'great':
      return 'Clear skies. Get out there.'
    case 'good':
      return 'A good night to look up.'
    case 'maybe':
      return 'Worth stepping outside.'
    case 'poor':
      return 'Clouds are winning tonight.'
    case 'skip':
      return 'Stay in, or plan ahead.'
  }
}

interface BriefingProps {
  city: CurrentLocation
  catalogueKey: string
  equipment?: Equipment
  /** Shared request from the home workspace. Omit to let the component fetch its own. */
  snapshot?: TonightSnapshot
  heading?: string
  savedCount?: number
  onPlan?: () => void
  onLog?: () => void
}

export function FeedBriefing(props: BriefingProps) {
  if (props.snapshot) return <BriefingView {...props} snapshot={props.snapshot} />
  return <SelfFetchingBriefing {...props} />
}

function SelfFetchingBriefing(props: BriefingProps) {
  const snapshot = useTonightPlan(props.city, props.catalogueKey)
  return <BriefingView {...props} snapshot={snapshot} />
}

function BriefingView({ city, equipment = 'small', snapshot, heading, savedCount = 0, onPlan, onLog }: BriefingProps & { snapshot: TonightSnapshot }) {
  const { plan, forecast, loading, refresh } = snapshot
  const clock = (value: string | null | undefined) =>
    value
      ? new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone })
      : '—'
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: city.timeZone })
  const place = shortPlace(city.name)
  const score = plan?.weatherAvailable ? tonightRatingScore(plan.rating) : null
  const scoreLabel = plan?.weatherAvailable ? tonightRatingLabel(plan.rating) : 'Not rated'
  const darkStart =
    plan?.darknessWindow.astronomicalDuskAt ?? plan?.darknessWindow.civilDuskAt ?? plan?.darknessWindow.sunsetAt ?? null
  const darkEnd = plan?.darknessWindow.astronomicalDawnAt ?? plan?.darknessWindow.civilDawnAt ?? null
  const windowLabel = darkStart && darkEnd ? `${clock(darkStart)} – ${clock(darkEnd)}` : 'No dark window tonight'
  const nextNight = plan?.nextClearWindow
    ? new Date(`${plan.nextClearWindow.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })
    : null

  return (
    <section className="tonight-hero" aria-label="Tonight's sky" data-component="feed-briefing">
      <div className="hero-sky-decor" aria-hidden="true" />

      <header className="hero-head">
        <div>
          <p className="hero-eyebrow">{heading ? 'Collection' : dateLabel} · {place}</p>
          <h1>{heading ?? `Tonight in ${place}`}</h1>
        </div>
        <button
          type="button"
          className="hero-refresh"
          aria-label={loading ? 'Refreshing tonight’s sky' : 'Refresh tonight’s sky'}
          onClick={refresh}
          disabled={loading}
        >
          <span aria-hidden="true">↻</span>
          <span>{loading ? 'Updating' : 'Refresh'}</span>
        </button>
      </header>

      <section className="sky-scorecard" aria-label="Tonight's scorecard">
        <div className="hero-score-row">
          <div className="hero-verdict-copy">
            <span className="data-label">Observing conditions</span>
            <h2>{verdictHeadline(plan, loading)}</h2>
            <p className="hero-reason">
              {loading && !plan
                ? 'Checking clouds, moonlight and dark hours for your location.'
                : plan?.reasons[0] ?? 'Weather and sky positions could not be calculated just now.'}
            </p>
            {plan && !plan.weatherAvailable && !loading && (
              <p className="hero-reason hero-reason-note">The forecast did not load. Positions and the plan still work.</p>
            )}
          </div>
          <div className="score-orbit" aria-label={score ? `${scoreLabel}, ${score} out of 5` : scoreLabel}>
            <svg viewBox="0 0 88 88" aria-hidden="true">
              <circle className="score-orbit-track" cx="44" cy="44" r={SCORE_RADIUS} />
              <circle
                className="score-orbit-value"
                cx="44"
                cy="44"
                r={SCORE_RADIUS}
                strokeDasharray={SCORE_CIRCUMFERENCE}
                strokeDashoffset={SCORE_CIRCUMFERENCE * (1 - (score ?? 0) / 5)}
              />
            </svg>
            <div className="score-orbit-copy">
              <strong>{score ?? '—'}</strong>
              <span>/5</span>
            </div>
            <small>{scoreLabel}</small>
          </div>
        </div>

        <dl className="hero-metrics sky-metrics">
          <div>
            <dt>Cloud</dt>
            <dd>{plan?.todayAdvisory ? `${Math.round(plan.todayAdvisory.cloudCoverPct)}%` : '—'}</dd>
          </div>
          <div>
            <dt>Rain</dt>
            <dd>{plan?.todayAdvisory ? `${Math.round(plan.todayAdvisory.precipitationChancePct)}%` : '—'}</dd>
          </div>
          <div>
            <dt>Moon lit</dt>
            <dd>{plan ? `${Math.round(plan.moonIlluminationPct)}%` : '—'}</dd>
          </div>
        </dl>
      </section>

      <section className="night-window" aria-label="Night timeline">
        <div className="hero-window-main">
          <span className="hero-window-icon" aria-hidden="true"><MobileIcon name="moon" size={19} /></span>
          <div>
            <span className="data-label">Best window to go out</span>
            <strong>{windowLabel}</strong>
          </div>
          <span className="hero-window-badge">{plan?.darknessWindow.astronomicalDuskAt ? 'Fully dark' : 'Dark hours'}</span>
        </div>
        <div className="night-timeline-line" aria-hidden="true">
          <span /><span /><span />
        </div>
        <dl className="night-window-times">
          <div><dt>Sunset</dt><dd>{clock(plan?.darknessWindow.sunsetAt)}</dd></div>
          <div><dt>Dark</dt><dd>{clock(darkStart)}</dd></div>
          <div><dt>Dawn</dt><dd>{clock(darkEnd)}</dd></div>
        </dl>
        {plan && !plan.darknessWindow.astronomicalDuskAt && (
          <p className="data-note">No full astronomical darkness at this location tonight. Times use the darkest available window.</p>
        )}
        {nextNight && plan?.todayAdvisory && (
          <p className="hero-next-clear">
            <span aria-hidden="true">→</span> Better forecast: {nextNight}, {Math.round(plan.nextClearWindow!.cloudCoverPct)}% cloud.
          </p>
        )}
      </section>

      {(onPlan || onLog) && (
        <div className="hero-actions">
          {onPlan && (
            <button type="button" className="az-btn az-btn-primary hero-plan-btn" onClick={onPlan}>
              <MobileIcon name="calendar" size={17} />
              {savedCount > 0 ? `Plan tonight · ${savedCount} saved` : 'Plan tonight'}
            </button>
          )}
          {onLog && (
            <button type="button" className="az-btn hero-log-btn" onClick={onLog}>
              <MobileIcon name="eye" size={17} />
              Log a night
            </button>
          )}
          <a className="hero-jump-link" href="#tonight-targets">See what’s up <span aria-hidden="true">↓</span></a>
        </div>
      )}

      <details className="forecast-disclosure">
        <summary>
          <span>Seven-night forecast</span>
          <small>{forecast?.days.length ? 'Cloud and rain after dark' : 'Open-Meteo'}</small>
        </summary>
        <section className="forecast-section" aria-label="Seven-night forecast">
          {forecast?.days.length ? (
            <div className="forecast-strip">
              {forecast.days.map((day, index) => (
                <div className={`forecast-day${index === 0 ? ' is-today' : ''}`} key={day.date}>
                  <time dateTime={day.date}>
                    {index === 0 ? 'Tonight' : new Date(`${day.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}
                  </time>
                  <span className="weather-symbol" aria-hidden="true">{day.cloudCoverPct < 30 ? '☾' : day.cloudCoverPct < 70 ? '◐' : '☁'}</span>
                  <strong>{Math.round(day.cloudCoverPct)}%</strong>
                  <span className="cloud-track"><i style={{ width: `${Math.max(0, Math.min(100, day.cloudCoverPct))}%` }} /></span>
                  <small>{Math.round(day.precipitationChancePct)}% rain</small>
                </div>
              ))}
            </div>
          ) : (
            <p className="data-note" role="status">
              {loading ? 'Fetching the night forecast…' : 'Open-Meteo is unavailable. Forecast values are not estimated.'}
            </p>
          )}
        </section>
      </details>

      <details className="photo-planner-disclosure">
        <summary>
          <span>Photo ideas</span>
          <small>What to shoot with your gear</small>
        </summary>
        {plan ? <PhotoPlanner city={city} plan={plan} equipment={equipment} /> : <p className="data-note">Photo ideas appear when the night plan is ready.</p>}
      </details>

      <p className="source-credit">Weather: Open-Meteo · Moon, darkness and positions: Astronomy Engine · Targets: Atlas sky catalogue</p>
    </section>
  )
}
