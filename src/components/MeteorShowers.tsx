import { METEOR_SHOWERS_2026, METEOR_SHOWER_CATALOGUE_VERSION, METEOR_SHOWER_SOURCE, bestMeteorWindow, formatLocalDateTime, localActivityDates, localTimeZonePeak, showersForDate } from '../lib/meteorShowers.mjs'
import type { CurrentLocation } from '../lib/currentLocation'
import { Link } from 'react-router-dom'

const now = () => new Date()
export function MeteorShowers({ place, selectedId }: { place: CurrentLocation; selectedId?: string }) {
  const timezone = place.source !== 'default' ? place.timeZone : undefined
  const items = selectedId ? METEOR_SHOWERS_2026.filter(item => item.id === selectedId) : showersForDate(now())
  return <section className="meteor-hub" aria-label="Meteor showers">
    {selectedId && <Link className="meteor-back" to="/app/showers">← All showers</Link>}
    {!timezone ? <div className="meteor-location-empty"><h2>Choose a location</h2><p>Shower times and dark viewing windows need a selected place with a time zone.</p></div> : <>
      <p className="document-intro">A 2026, year-specific guide to activity dates, nominal peak times and when each radiant is above your dark sky in {place.name}. Actual maxima can vary.</p>
      {items.length ? <div className="meteor-list">{items.map(shower => {
        const dates = localActivityDates(shower, timezone)
        const window = bestMeteorWindow(shower, place, now())
        return <article className="meteor-card" key={shower.id} id={shower.id}>
          <div className="meteor-card-heading"><span className="data-label">{window ? 'Active · local sky' : Date.parse(`${shower.activityStart}T00:00:00Z`) > Date.now() ? 'Upcoming' : 'Activity period'}</span><h2>{shower.name}</h2><p>Radiant in {shower.radiant} · ZHR {shower.zhr}</p></div>
          <dl className="meteor-facts"><div><dt>Activity (UTC)</dt><dd>{shower.activityStart} – {shower.activityEnd}</dd></div><div><dt>Activity ({place.name})</dt><dd>{dates.start === dates.end ? dates.start : `${dates.start} – ${dates.end}`}</dd></div><div><dt>Nominal peak</dt><dd>{localTimeZonePeak(shower, timezone)}<small>Local conversion of the published UTC peak. Observed maxima may differ.</small></dd></div></dl>
          {window ? <div className="meteor-window"><strong>Best local dark window</strong><p>{formatLocalDateTime(window.start, timezone)} – {formatLocalDateTime(window.end, timezone)}</p><p>Radiant reaches about {window.radiantAltitude}° while the Sun is below −18° astronomical twilight. Moon illumination: about {window.moonPct}%.</p>{window.date !== dates.peak && <p>{window.peak ? `The nominal peak converts to ${formatLocalDateTime(window.peak, timezone)}; the best local dark window is later, on ${window.date}, when the radiant has risen higher.` : `The nominal peak date converts to ${dates.peak}; the best local dark window is ${window.date}, when the radiant is higher and the sky is dark.`}</p>}<p className="meteor-cloud-note">Cloud cover is not included. This is a dark-sky geometry window, not a cloud forecast.</p></div> : <div className="meteor-window meteor-no-window"><strong>No useful dark window found in the remaining activity period</strong><p>No time meets both conditions: radiant at least 15° above the horizon and Sun at least 18° below it during the next 14 days. Try an earlier or later year’s calendar.</p></div>}
          {shower.nominalPeakUtcRange && <p>The published peak is a two-hour UTC range; local observation conditions may favour a different time.</p>}
          <Link className="meteor-open-detail" to={`/app/showers/${shower.id}`} aria-label={`Open ${shower.name} details`}>Open details →</Link>
          <p className="meteor-source">Source: <a href={METEOR_SHOWER_SOURCE} target="_blank" rel="noreferrer">International Meteor Organization, 2026 calendar</a> · {METEOR_SHOWER_CATALOGUE_VERSION}</p>
        </article>
      })}</div> : <p className="empty-state">No 2026 shower activity remains. The next year-specific calendar is not in this catalogue yet.</p>}
    </>}
  </section>
}
export function MeteorShowerFeedCard({ place, onOpen }: { place: CurrentLocation; onOpen: (id: string) => void }) {
  if (place.source === 'default') return null
  const next = showersForDate(now()).find(item => Date.parse(`${item.activityStart}T23:59:59Z`) >= Date.now() || Date.parse(`${item.activityEnd}T23:59:59Z`) >= Date.now())
  if (!next) return null
  const zone = place.timeZone
  return <button type="button" className="meteor-feed-card" onClick={() => onOpen(next.id)}><span className="data-label">Meteor showers · {METEOR_SHOWER_CATALOGUE_VERSION}</span><strong>{next.name} {Date.parse(`${next.activityStart}T00:00:00Z`) > Date.now() ? 'is coming up' : 'are active'}</strong><span>{zone ? `Nominal peak: ${localTimeZonePeak(next, zone)} · See the local dark window in ${place.name}` : 'Choose a location to see the local peak and dark viewing window.'}</span><span className="text-button">Open shower guide →</span></button>
}
