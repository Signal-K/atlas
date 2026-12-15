import { METEOR_SHOWER_CATALOGUES, bestMeteorWindow, featuredMeteorShower, findMeteorShower, formatLocalDate, formatLocalDateTime, localActivityDates, localTimeZonePeak, meteorCatalogueFor, meteorShowerYear, showerState, showersByYear } from '../lib/meteorShowers.mjs'
import type { CurrentLocation } from '../lib/currentLocation'
import { Link } from 'react-router-dom'
import { showerFeedImage } from '../lib/feedImages'
import { FeedCover } from './FeedCover'

const now = () => new Date()
const FOURTEEN_DAYS_MS = 14 * 86_400_000
type Shower = NonNullable<ReturnType<typeof findMeteorShower>>

// Without a location the published UTC peak is the honest time to show: no
// city is guessed, and the reader can still convert it themselves.
function utcPeakLabel(shower: Shower) {
  const label = localTimeZonePeak(shower, 'UTC')
  return label.endsWith('(nominal peak date)') ? label : `${label} UTC`
}

export function MeteorShowers({ place, selectedId, onChooseLocation }: { place: CurrentLocation; selectedId?: string; onChooseLocation?: () => void }) {
  const hasLocation = place.source !== 'default'
  // A geolocation fix has coordinates but no API-supplied zone; the browser's
  // own zone is the right fallback for it. A placeholder location has neither
  // and must stay unset instead of falling back to Melbourne. Without a
  // location the catalogue still lists worldwide UTC dates and peaks; only
  // the local dark-window calculation stays off.
  const timezone = hasLocation ? (place.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone) : 'UTC'
  const current = now()
  const selectedShower = selectedId ? findMeteorShower(selectedId) : null
  const knownSelection = !selectedId || Boolean(selectedShower)
  const groups: [string, Shower[]][] = selectedShower
    ? [[String(meteorShowerYear(selectedShower)), [selectedShower]]]
    : showersByYear(current).map(([year, list]) => [String(year), list])
  const catalogueYears = METEOR_SHOWER_CATALOGUES.map(catalogue => catalogue.year)
  const yearsLabel = catalogueYears.length > 1 ? `${catalogueYears[0]}–${catalogueYears.at(-1)}` : String(catalogueYears[0])

  function renderCard(shower: Shower) {
    const dates = localActivityDates(shower, timezone)
    const status = showerState(shower, current)
    const startsIn = status.startsAt.getTime() - current.getTime()
    // Only calculate once a shower is active or within 14 days of starting;
    // once eligible, scan its whole activity period rather than truncating.
    const window = hasLocation && (status.state === 'active' || (status.state === 'upcoming' && startsIn <= FOURTEEN_DAYS_MS))
      ? bestMeteorWindow(shower, { ...place, timeZone: timezone }, current)
      : null
    const catalogue = meteorCatalogueFor(shower)
    const statusLabel = status.state === 'active'
      ? 'Active now'
      : status.state === 'upcoming'
        ? `Upcoming · starts ${formatLocalDate(dates.start)}`
        : 'Activity ended'
    const peakLabel = hasLocation ? localTimeZonePeak(shower, timezone) : utcPeakLabel(shower)
    return <article className="meteor-card" key={shower.id} id={shower.id}>
      <div className="meteor-card-heading"><span className="data-label">{statusLabel}</span><h2>{shower.name}</h2><p>Radiant in {shower.radiant} · ZHR {shower.zhr}</p></div>
      <dl className="meteor-facts">
        <div><dt>Activity (UTC dates)</dt><dd>{formatLocalDate(shower.activityStart)} – {formatLocalDate(shower.activityEnd)}</dd></div>
        {hasLocation && <div><dt>Activity near {place.name}</dt><dd>{dates.start === dates.end ? formatLocalDate(dates.start) : `${formatLocalDate(dates.start)} – ${formatLocalDate(dates.end)}`}</dd></div>}
        <div><dt>Nominal peak</dt><dd>{peakLabel}<small>{hasLocation ? 'Local conversion of the published UTC peak. Observed maxima may differ.' : 'Published UTC peak. Choose a location to convert it to local time.'}</small></dd></div>
      </dl>
      {window ? <div className="meteor-window">
        <strong>Best local dark window</strong>
        <p>{formatLocalDateTime(window.start, timezone)} – {formatLocalDateTime(window.end, timezone)}</p>
        <p>Radiant reaches about {window.radiantAltitude}° while the Sun is below −18° astronomical twilight. Moon illumination: about {window.moonPct}%.</p>
        {window.date !== dates.peak && <p>The nominal peak is {peakLabel}; the best local dark window falls {window.date > dates.peak ? 'after' : 'before'} it, on {formatLocalDate(window.date)}. Atlas weighs radiant height, darkness and moonlight across the activity period, and this window scores highest.</p>}
        <p className="meteor-cloud-note">Cloud cover is not included. This is a dark-sky geometry window, not a cloud forecast.</p>
      </div> : hasLocation ? (status.state === 'upcoming' && startsIn > FOURTEEN_DAYS_MS
        ? <div className="meteor-window meteor-window-pending"><strong>Best local dark window not calculated yet</strong><p>Atlas calculates the local dark window when the shower is within 14 days of starting. Check back closer to {formatLocalDate(dates.start)}.</p></div>
        : status.state === 'ended'
          ? <div className="meteor-window meteor-no-window"><strong>This shower’s activity period has ended</strong><p>Pick an active or upcoming shower from the list to see its local dark window.</p></div>
          : <div className="meteor-window meteor-no-window"><strong>No useful dark window found</strong><p>No time in the next 14 days meets both conditions: the radiant at least 15° above the horizon and the Sun at least 18° below it. A radiant that stays low from this latitude, or polar daylight, can cause this.</p></div>)
        : status.state === 'ended'
          ? <div className="meteor-window meteor-no-window"><strong>This shower’s activity period has ended</strong><p>Pick an active or upcoming shower from the list to see its dates.</p></div>
          : <div className="meteor-window meteor-window-pending"><strong>Local dark window needs a location</strong><p>Choose a location to calculate a local dark viewing window for this shower.</p></div>}
      {shower.nominalPeakUtcRange && <p className="meteor-range-note">The published peak is a two-hour UTC range; local observation conditions may favour a different time.</p>}
      {!selectedId && <Link className="meteor-open-detail" to={`/app/showers/${shower.id}`} aria-label={`Open ${shower.name} details`}>Open details →</Link>}
      <p className="meteor-source">Source: <a href={catalogue.source} target="_blank" rel="noreferrer">International Meteor Organization, {catalogue.year} calendar</a></p>
    </article>
  }

  return <section className="meteor-hub" aria-label="Meteor showers">
    {selectedId && <Link className="meteor-back" to="/app/showers">← All showers</Link>}
    {!knownSelection ? <p className="empty-state">We couldn’t find that meteor shower. <Link to="/app/showers">Browse all showers</Link>.</p> : <>
      <p className="document-intro">{hasLocation ? `Activity dates, peak times and dark-sky windows for ${place.name}, from the International Meteor Organization ${yearsLabel} calendar.` : `Activity dates and nominal peaks for every shower, worldwide, from the International Meteor Organization ${yearsLabel} calendar. Choose a location to add local dark-sky windows.`}</p>
      {!hasLocation && <div className="dictionary-location-cta meteor-location-cta"><p>Times show in UTC until Atlas knows where you are. No city is guessed.</p>{onChooseLocation && <button type="button" className="quiet-button" onClick={onChooseLocation}>Choose a location</button>}</div>}
      {groups.length ? groups.map(([year, list]) => <section className="meteor-year" key={year} aria-label={`${year} meteor showers`}>
        {!selectedId && <h2 className="meteor-year-heading">{year}</h2>}
        <div className="meteor-list">{list.map(shower => renderCard(shower))}</div>
      </section>) : <p className="empty-state">No shower activity remains in the {yearsLabel} catalogue. The next year’s calendar is not added yet.</p>}
    </>}
  </section>
}

export function MeteorShowerFeedCard({ place, onOpen }: { place: CurrentLocation; onOpen: (id: string) => void }) {
  const hasLocation = place.source !== 'default'
  const current = now()
  const next = featuredMeteorShower(current)
  if (!next) return null
  const zone = place.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const status = showerState(next, current)
  const dates = localActivityDates(next, zone)
  const peak = hasLocation ? localTimeZonePeak(next, zone) : utcPeakLabel(next)
  const startDate = new Date(`${dates.start}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return <button type="button" className="meteor-feed-card" onClick={() => onOpen(next.id)}>
    <span className="news-cover-wrap"><FeedCover image={showerFeedImage(next)} className="news-cover meteor-feed-cover" /></span>
    <span className="meteor-feed-body">
      <span className="data-label">Meteor showers</span>
      <strong>{next.name} {status.state === 'active' ? 'are active now' : 'is coming up'}</strong>
      <span className="meteor-feed-copy">{status.state === 'active' ? 'Started' : 'Starts'} {startDate} · Peak {peak}{hasLocation ? ` · Dark window in ${place.name}` : ' · Set a location for local dark windows'}</span>
      <span className="meteor-feed-cta">Open shower guide →</span>
    </span>
  </button>
}
