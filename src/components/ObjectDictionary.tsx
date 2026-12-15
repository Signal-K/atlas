import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CurrentLocation } from '../lib/currentLocation'
import { DICTIONARY_TARGETS, DICTIONARY_KINDS, DICTIONARY_CONSTELLATIONS, DICTIONARY_BY_ID, dateKey, fitsGear, formatViewingDate, nextObservingSample, observingSamples, targetMatchesQuery, type DictionaryTarget } from '../lib/objectDictionary'
import { targetFeedImage } from '../lib/feedImages'
import { FeedCover } from './FeedCover'

const PAGE_SIZE = 30
const halfDay = 12 * 60 * 60_000
type Open = (target: DictionaryTarget) => void

export function ObjectDictionary({ city, query, saved, onOpen, onChooseLocation }: { city: CurrentLocation; query: string; saved: string[]; onOpen: Open; onChooseLocation?: () => void }) {
  const [kind, setKind] = useState('')
  const [constellation, setConstellation] = useState('')
  const [gear, setGear] = useState('')
  const [window, setWindow] = useState('')
  const [page, setPage] = useState({ query, limit: PAGE_SIZE })
  const resetPage = () => setPage({ query, limit: PAGE_SIZE })
  const search = useDeferredValue(query)
  const savedIds = useMemo(() => new Set(saved), [saved])
  const hasLocation = city.source !== 'default'
  const results = useMemo(() => {
    const filtered = DICTIONARY_TARGETS.filter(target =>
      targetMatchesQuery(target, search) && (!kind || target.kind === kind) &&
      (!constellation || target.constellation === constellation) && fitsGear(target, gear))
    if (!window || !hasLocation) return filtered
    const now = new Date()
    const sky = observingSamples(city, now)
    // An observing night spans two dates. Use noon as the day break, not midnight.
    const key = (at: Date) => dateKey(new Date(at.getTime() - halfDay), city.timeZone)
    // Before noon the current night is over, so "Tonight" means the next
    // night of darkness in the samples. Using key(now) here returned the
    // finished night's key and left the filter at 0 objects all morning.
    let tonight = key(now)
    if (!sky.samples.some(({ at }) => key(at) === tonight)) {
      tonight = sky.samples.length ? key(sky.samples[0].at) : ''
    }
    const samples = window === 'tonight' ? sky.samples.filter(({ at }) => key(at) === tonight) : sky.samples
    return filtered.filter(target => nextObservingSample(target, { ...sky, samples }) !== null)
  }, [search, kind, constellation, gear, window, city, hasLocation])
  const count = page.query === search ? page.limit : PAGE_SIZE
  return <section className="object-dictionary" aria-label="Sky objects">
    <p className="document-intro">{hasLocation ? `Find and save sky objects. Viewing times use the sky above ${city.name}.` : 'Find and save sky objects. Choose a location to see viewing times.'}</p>
    {!hasLocation && <div className="dictionary-location-cta">
      <p>Viewing times are off until Atlas knows where you are. No city is guessed.</p>
      {onChooseLocation && <button type="button" className="quiet-button" onClick={onChooseLocation}>Choose a location</button>}
    </div>}
    <div className="dictionary-filters">
      <label>Object type<select value={kind} onChange={event => { setKind(event.target.value); resetPage() }}><option value="">Any type</option>{DICTIONARY_KINDS.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Constellation<select value={constellation} onChange={event => { setConstellation(event.target.value); resetPage() }}><option value="">Any constellation</option>{DICTIONARY_CONSTELLATIONS.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Equipment<select value={gear} onChange={event => { setGear(event.target.value); resetPage() }}><option value="">Any gear</option><option>Naked eye</option><option>Binoculars</option><option>Telescope</option></select></label>
      <label>Viewing time<select value={hasLocation ? window : ''} disabled={!hasLocation} onChange={event => { setWindow(event.target.value); resetPage() }}><option value="">{hasLocation ? 'Any time' : 'Needs location'}</option><option value="tonight">Tonight</option><option value="week">Next 7 nights</option></select></label>
    </div>
    <p className="dictionary-count" role="status">{results.length.toLocaleString()} of {DICTIONARY_TARGETS.length.toLocaleString()} objects</p>
    {results.length ? <ul className="dictionary-results">
      {results.slice(0, count).map(target => <li key={target.id}><TargetRow target={target} onOpen={onOpen} saved={savedIds.has(target.id)} /></li>)}
    </ul> : <p className="empty-state">No matching objects. Try a different search or remove a filter.</p>}
    {count < results.length && <button type="button" className="quiet-button" onClick={() => setPage({ query: search, limit: count + PAGE_SIZE })}>Show more objects</button>}
    <p className="dictionary-sources">Catalogues: <a href="https://doi.org/10.26093/cds/vizier">CDS/VizieR</a> and <a href="https://github.com/mattiaverga/OpenNGC">OpenNGC (CC BY-SA 4.0)</a>.</p>
  </section>
}

function TargetRow({ target, onOpen, saved, hint }: { target: DictionaryTarget; onOpen: Open; saved?: boolean; hint?: string }) {
  return <button className="dictionary-row" type="button" onClick={() => onOpen(target)}>
    <FeedCover image={targetFeedImage(target)} className="dictionary-row-thumb" />
    <span>
      <strong>{target.name}</strong>
      <small>{hint || [target.kind, target.constellation, target.minimum].filter(Boolean).join(' · ')}</small>
    </span>
    <span className="dictionary-row-end">{saved ? 'Saved' : <span aria-hidden="true">›</span>}</span>
  </button>
}

export function DictionaryTargetDetails({ target, city, saved, onToggle, onChooseLocation }: { target: DictionaryTarget; city: CurrentLocation; saved: boolean; onToggle: () => void; onChooseLocation?: () => void }) {
  const hasLocation = city.source !== 'default'
  const image = targetFeedImage(target)
  const next = useMemo(() => hasLocation ? nextObservingSample(target, observingSamples(city, new Date())) : null, [city, target, hasLocation])
  return <div className="dictionary-detail">
    <FeedCover image={image} className="detail-image" />
    <p className="detail-image-credit">{image.credit} · {image.license}</p>
    <p className="dictionary-count">{[target.kind, target.constellation].filter(Boolean).join(' · ')}</p>
    <p>{target.description}</p>
    <dl>
      <dt>Minimum equipment</dt><dd>{target.minimum}</dd>
      <dt>Recommended</dt><dd>{target.recommended}</dd>
      {target.magnitude !== undefined && <><dt>Visual magnitude</dt><dd>{target.magnitude}</dd></>}
      {target.sizeDeg !== undefined && <><dt>Apparent size</dt><dd>{target.sizeDeg}°</dd></>}
    </dl>
    <div className="dictionary-window">
      {hasLocation ? <>
        <strong>Next viewing opportunity · {city.name}</strong>
        <p>{next ? `Around ${formatViewingDate(next, city.timeZone)}` : 'No suitable night-time position found in the next 7 days.'}</p>
        <small>Approximate geometry: 15° above the horizon with the Sun at least 12° below it. Check cloud and local conditions separately.</small>
      </> : <>
        <strong>Viewing times need your location</strong>
        <p>Atlas does not guess a city. Choose where you are observing to see when {target.name} is next above a dark horizon.</p>
        {onChooseLocation && <button type="button" className="quiet-button" onClick={onChooseLocation}>Choose a location</button>}
      </>}
    </div>
    <button type="button" className="quiet-button" aria-pressed={saved} onClick={onToggle}>{saved ? 'Remove from Feed' : 'Add to Feed'}</button>
    {saved && <p className="dictionary-save-note" role="status">Saved to Feed and More targets and events on this device.</p>}
  </div>
}

export function SavedDictionaryTargets({ ids, city, onOpen, extended = false }: { ids: string[]; city: CurrentLocation; onOpen: Open; extended?: boolean }) {
  const targets = useMemo(() => ids.map(id => DICTIONARY_BY_ID.get(id)).filter((target): target is DictionaryTarget => Boolean(target)), [ids])
  const [expanded, setExpanded] = useState(false)
  const hasLocation = city.source !== 'default'
  const visible = expanded ? targets : targets.slice(0, extended ? 15 : 5)
  const sky = useMemo(() => extended && hasLocation && targets.length ? observingSamples(city, new Date()) : undefined, [city, extended, targets.length, hasLocation])
  if (!targets.length) return null
  return <section className="saved-dictionary-targets" aria-label={extended ? 'Saved targets in extended feed' : 'Saved targets'}>
    <div className="dictionary-section-heading"><h2>Saved targets</h2>{!extended && <Link to="/app/dictionary">Open Dictionary</Link>}</div>
    {!hasLocation && <p className="dictionary-save-note">Set a location to see when these targets are visible.</p>}
    <ul className="dictionary-results">{visible.map(target => {
      const next = sky ? nextObservingSample(target, sky) : undefined
      const hint = next ? `${formatViewingDate(next, city.timeZone)} · geometry only` : sky ? 'No viewing opportunity in the next 7 days' : undefined
      return <li key={target.id}><TargetRow target={target} onOpen={onOpen} hint={hint} /></li>
    })}</ul>
    {targets.length > visible.length && <button type="button" className="quiet-button" onClick={() => setExpanded(true)}>Show all {targets.length} saved targets</button>}
  </section>
}
