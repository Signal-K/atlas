import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { getManualCity, persistManualLocation } from '../lib/currentLocation'
import { setWorkspaceValue } from '../lib/workspaceSync'
import { cityLabel, type City } from '../lib/cities'
import { LocationSearchInput } from '../components/LocationSearchInput'
import { fetchViewingForecast, localDateKey, type ViewingForecast } from '../lib/weather'
import { isMoonWaxingAt, moonIlluminationPctAt, moonPhaseNameAt } from '../lib/moonPhase'
import { moonLitPath } from '../lib/moonDisc.mjs'
import { buildPhotoTargets, type PhotoGear } from '../lib/photoPlanner'
import { directionsUrl, rankDarkSkySites } from '../lib/darkSky'
import { zonedWallTimeToUtc } from '../lib/timeZone'
import { fetchSkyglow, type SkyBrightness } from '../lib/skyglow'
import './review.css'


type GlyphName = 'cloud' | 'moon' | 'sky' | 'search' | 'camera' | 'pin' | 'clock' | 'arrow' | 'book' | 'spark' | 'route'
function Glyph({name, size = 22}: {name: GlyphName; size?:number}) {
  const paths: Record<GlyphName,string> = {
    cloud:'M6 17a4 4 0 0 1-.5-8A6 6 0 0 1 17 8a4.5 4.5 0 0 1 .5 9H6Z',
    moon:'M20 15.6A9 9 0 0 1 8.4 4 9 9 0 1 0 20 15.6Z',
    sky:'M3 17h18M5 14V9m7 5V5m7 9v-3M3 20h18',
    search:'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Zm5-2L21 21',
    camera:'M3 7h4l2-3h6l2 3h4v13H3V7Zm9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    pin:'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11Zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2',
    arrow:'M4 12h15m-6-6 6 6-6 6',
    book:'M3 5a10 10 0 0 1 9 2 10 10 0 0 1 9-2v14a10 10 0 0 0-9 2 10 10 0 0 0-9-2V5Zm9 2v14',
    spark:'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z',
    route:'M5 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 7v6h14v4'
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
function IconTile({name}: {name:GlyphName}) { return <span className="sky-icon"><Glyph name={name}/></span> }
function MoonGraphic({fraction,date,latitude}: {fraction:number;date:Date;latitude:number}) {
  return <svg className="moon-readout" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="24" fill="#111c32" stroke="#777b9b"/><path d={moonLitPath({cx:28,cy:28,r:23.5,illuminatedFraction:fraction,waxing:isMoonWaxingAt(date),southernHemisphere:latitude<0})} fill="#f6efd9"/></svg>
}
function SkyglowScale({value}: {value:number}) {
  return <div className="skyglow-scale" aria-hidden="true">{Array.from({length:9},(_,i)=><span key={i} className={i+1===value?'selected':''}/>)}</div>
}

const compactQuery = '(max-width: 760px), (max-width: 932px) and (max-height: 500px) and (pointer: coarse)'
function useCompactReview() {
  const [compact, setCompact] = useState(() => window.matchMedia(compactQuery).matches)
  useEffect(() => {
    const media = window.matchMedia(compactQuery)
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return compact
}

function SkyReview() {
  const heroSearch = document.getElementById('hero-city-search')
  const compact = useCompactReview()
  const [photosExpanded, setPhotosExpanded] = useState(false)
  const [tripsExpanded, setTripsExpanded] = useState(false)
  const [photoGear,setPhotoGear] = useState<PhotoGear>('phone')
  const [city, setCity] = useState<City | null>(() => getManualCity())
  const [query, setQuery] = useState(() => city ? cityLabel(city) : '')
  const chooseCity = (place: City) => {
    persistManualLocation(place)
    setWorkspaceValue('local','preference:location',place)
    setForecast(null); setStatus('loading'); setBrightness(null); setBrightnessStatus('loading'); setCity(place); setQuery(cityLabel(place))
    // Selecting a city is not navigation. Keep the active picker in place.
  }
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      const link = event.target.closest('a[href="#photo-opportunities"], a[data-city-focus]')
      if (!link) return
      if (city) {
        if (compact && link.getAttribute('href') === '#photo-opportunities') {
          // The visitor explicitly asked for photography; open its disclosure
          // before the anchor is followed. City selection itself never scrolls.
          setPhotosExpanded(true)
        }
        return
      }
      event.preventDefault()
      document.getElementById('sky-city')?.scrollIntoView({block:'center'})
      document.getElementById('sky-city')?.focus({preventScroll:true})
    }
    document.addEventListener('click',onClick)
    return () => document.removeEventListener('click',onClick)
  },[city,compact])
  useEffect(()=>{
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      const saved = getManualCity()
      setCity(saved);setQuery(saved?cityLabel(saved):'')
    }
    window.addEventListener('pageshow',restore)
    return ()=>window.removeEventListener('pageshow',restore)
  },[])
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [status, setStatus] = useState<'idle'|'loading'|'ready'|'error'>('idle')
  const [retry, setRetry] = useState(0)
  const [brightness, setBrightness] = useState<SkyBrightness | null>(null)
  const [brightnessStatus, setBrightnessStatus] = useState<'idle'|'loading'|'ready'|'unavailable'|'limited'>('idle')
  useEffect(() => {
    if (!city) return
    const controller = new AbortController()
    let active = true
    setBrightness(null); setBrightnessStatus('loading')
    fetchSkyglow(city.lat, city.lon, controller.signal)
      .then(data => { if (active) { setBrightness(data); setBrightnessStatus('ready') } })
      .catch(error => { if (active) setBrightnessStatus(error.message === 'limited' ? 'limited' : 'unavailable') })
    return () => { active = false; controller.abort() }
  }, [city])
  useEffect(() => {
    if (!city) return
    let active = true
    setForecast(null)
    setStatus('loading')
    fetchViewingForecast(city.lat, city.lon, 7, true).then(data => {
      if (!active) return
      if (!data.days.length || !data.timeZone) throw new Error('No nightly data')
      setForecast(data); setStatus('ready')
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [city, retry])
  const zone = forecast?.timeZone ?? city?.timeZone
  const now = useMemo(() => new Date(), [city, forecast, retry])
  const localDate = zone ? localDateKey(now.toISOString(), zone) : undefined
  const tonight = forecast?.days.find(day => day.date === localDate)
  // Evening-date forecast and astronomy must describe the same night, even
  // when the visitor opens the preview before dawn in another timezone.
  const eveningStart = zone && localDate ? zonedWallTimeToUtc(Date.parse(localDate + 'T18:00:00Z'), zone) : null
  const photoStartMs = eveningStart ? Math.max(now.getTime(), eveningStart.getTime()) : null
  const moonTime = zone && localDate ? zonedWallTimeToUtc(Date.parse(localDate + 'T23:00:00Z'), zone) : null
  const moon = moonTime ? moonIlluminationPctAt(moonTime) : null
  const photos = useMemo(() => {
    if (!city || !zone || photoStartMs === null) return []
    const times = [new Date(photoStartMs)]
    const better = forecast?.days.find(day => day.date > (localDate ?? '') && day.cloudCoverPct < 40 && day.precipitationChancePct < 30)
    if (better) times.push(zonedWallTimeToUtc(Date.parse(better.date + 'T18:00:00Z'), zone))
    return times.flatMap(time => buildPhotoTargets(city.lat, city.lon, time, zone, photoGear, moonIlluminationPctAt(time)).slice(0, 2))
  }, [city, zone, photoStartMs, forecast, localDate, photoGear])
  const trips = city ? rankDarkSkySites(city.lat, city.lon, 2) : []
  const timeLabel = (iso: string) => {
    const date=new Date(iso)
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',hourCycle:'h23'}).format(date))
    return (hour<12?'After midnight · ':'Evening · ')+new Intl.DateTimeFormat(undefined,{timeZone:zone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(date)
  }
  const datasetOlder = brightness ? (now.getUTCFullYear()-brightness.dataset.year)*12 + now.getUTCMonth()+1-brightness.dataset.month >= 12 : false
  const qualityNotes = brightness ? [...new Set([...brightness.quality.flags, ...(brightness.dataset.fallbackUsed && brightness.dataset.fallbackReason ? [brightness.dataset.fallbackReason] : [])])].map(note => note.replaceAll('_',' ')).join(', ') : ''
  const modelNote = brightness?.bortleClass == null ? null : brightness.bortleClass >= 6 ? 'City lights hide faint objects. On a clear night, start with the Moon or bright planets.' : brightness.bortleClass <= 3 ? 'If the sky is clear and the Moon is dim, try fainter objects.' : 'Start with bright objects and find a spot away from streetlights.'
  const advice = tonight ? tonight.cloudCoverPct >= 70 || tonight.precipitationChancePct >= 50 ? 'Plan indoors tonight.' : tonight.cloudCoverPct >= 30 ? 'Watch for gaps in the clouds.' : 'Go outside tonight.' : 'Choose a city to find your sky.'
  const cloudy = Boolean(tonight && (tonight.cloudCoverPct >= 70 || tonight.precipitationChancePct >= 50))
  const verdictTone = status !== 'ready' || !tonight ? 'unknown' : cloudy ? 'poor' : tonight.cloudCoverPct >= 30 ? 'mixed' : 'good'
  const localCalendar = (date: string) => new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))
  const groupedPhotos=new Map<string,typeof photos>()
  for(const photo of photos){const group=groupedPhotos.get(photo.id)??[];if(!group.some(existing=>existing.bestTime===photo.bestTime))group.push(photo);groupedPhotos.set(photo.id,group)}
  const photoTips = [...new Map(photos.map(photo=>[photo.howTo,photo.kind==='moon'?'Moon':photo.kind==='planet'?'Planets':photo.title])).entries()]
  const clearer = forecast?.days.filter(day=>day.date>(localDate??'')&&day.cloudCoverPct<40).slice(0,2) ?? []
  const glowLabel = brightness?.bortleClass == null ? (brightnessStatus === 'loading' ? 'Checking…' : 'Unavailable') : brightness.bortleClass >= 6 ? 'Bright city sky' : brightness.bortleClass <= 3 ? 'Darker sky' : 'Some skyglow'
  const searchControl=<label className="sky-city-label" htmlFor="sky-city">Town or city<div className="sky-search-wrap"><Glyph name="search" size={19}/><LocationSearchInput id="sky-city" value={query} onChange={setQuery} onSelect={chooseCity} dismissOnSelect/></div></label>
  const verdict = city && <div className={'sky-verdict-card '+verdictTone}>
      <div className="sky-verdict-copy"><IconTile name={cloudy ? 'cloud' : status === 'ready' && tonight ? 'spark' : 'sky'}/><div><p className="sky-eyebrow">Tonight{heroSearch && compact ? ' · '+city.name : ''}</p><p className="sky-advice" role="status">{status === 'loading' ? 'Checking the forecast…' : status === 'error' ? 'Forecast unavailable. Check again before heading outside.' : tonight ? advice : 'No forecast available for this evening.'}</p>{modelNote && <p className="sky-model-note">{modelNote}</p>}</div></div>
      <div className="sky-verdict-actions">{(status === 'error' || (status === 'ready' && !tonight)) && <button className="sky-retry" onClick={() => setRetry(value => value + 1)}>Retry forecast</button>}<a className="sky-primary" href={cloudy ? '/app/skills' : '/app/hub'}><Glyph name={cloudy?'book':'spark'} size={18}/>{cloudy ? 'Try a learning pathway' : 'Open the observing guide'}<Glyph name="arrow" size={18}/></a></div>
      {heroSearch && compact && <a className="sky-details-link" href="#tonight">Sky conditions & more <Glyph name="arrow" size={15}/></a>}
    </div>
  return <div className="sky-review">
    {heroSearch && createPortal(<div className="sky-review sky-search-inline">{searchControl}{compact && verdict}</div>,heroSearch)}
    <div className={heroSearch?"sky-header has-hero-search":"sky-header"}>
      <div className="sky-header-intro"><IconTile name="spark"/><div><p className="sky-eyebrow">Your sky tonight</p><h2>{city ? city.name : 'Start where you are.'}</h2><p>{city && localDate ? new Intl.DateTimeFormat(undefined, {timeZone: zone, weekday: "long", month: "long", day: "numeric"}).format(eveningStart!) + " evening" : "Choose a city to see tonight’s sky."}</p></div></div>
      {!heroSearch && searchControl}
    </div>
    {city && <div aria-live="polite" className="sky-result">
      {(!heroSearch || !compact) && verdict}
      <div className="sky-widgets">
        <article><div className="metric-label"><IconTile name="cloud"/><span>Clouds</span></div><div className="metric-value"><strong>{tonight ? Math.round(tonight.cloudCoverPct) + '%' : '—'}</strong>{tonight && <div className="cloud-track" aria-hidden="true"><i style={{width:Math.max(0,Math.min(100,tonight.cloudCoverPct))+'%'}}/></div>}</div><small>18:00–06:00 local mean · Open-Meteo</small></article>
        <article><div className="metric-label"><IconTile name="moon"/><span>Moon tonight</span></div><div className="metric-value"><strong>{moon === null ? '—' : Math.round(moon) + '%'}</strong>{moon !== null && moonTime && <MoonGraphic fraction={moon/100} date={moonTime} latitude={city.lat}/>}</div><small>{moonTime === null ? 'Location timezone unavailable' : moonPhaseNameAt(moonTime) + ' · illuminated at 23:00 local'}</small></article>
        <article><div className="metric-label"><IconTile name="sky"/><span>Light pollution</span></div><div className="metric-value glow-value"><strong>{glowLabel}</strong>{brightness?.bortleClass != null && <SkyglowScale value={brightness.bortleClass}/>}</div>
          {brightness ? <><small>Modeled skyglow · {brightness.quality.coverageVerified ? 'coverage verified' : 'coverage unverified'} · {brightness.dataset.year}-{String(brightness.dataset.month).padStart(2,'0')}{brightness.dataset.fallbackUsed ? ' · earlier fallback' : datasetOlder ? ' · historical model' : ''}</small>
          <small><a className="sky-credit" href="https://darkskysites.com" target="_blank" rel="noreferrer">Light Pollution Data by DarkSkySites.com</a></small>
          <details className="sky-model-details"><summary>What does this mean?</summary><small>{brightness.bortleClass != null ? 'Estimated Bortle '+brightness.bortleClass+' · ' : ''}{brightness.sqm != null ? brightness.sqm.toFixed(2)+' SQM (mag/arcsec²). ' : ''}Bortle 1 is darkest, 9 is brightest. Higher SQM means darker skies. This is a model, not a live measurement.</small><small>Quality: {brightness.quality.status}{qualityNotes ? ' · '+qualityNotes : ''}</small></details></> : <small>{brightnessStatus === 'limited' ? 'Provider limit reached. Try another time.' : brightnessStatus === 'loading' ? 'Checking the city skyglow model.' : 'No reliable model available. No estimate shown.'}</small>}
        </article>
      </div>
      <details id="photo-opportunities" className="sky-panel sky-secondary" open={!compact || photosExpanded} onToggle={event=>{ if (compact) setPhotosExpanded(event.currentTarget.open) }}>
        <summary className="sky-secondary-summary"><IconTile name="camera"/><span>Photo opportunities</span><span aria-hidden="true" className="sky-secondary-chevron"/></summary>
        <div className="sky-secondary-content"><div className="sky-section-head"><IconTile name="camera"/><div><h3>Photo opportunities</h3><p>{cloudy ? 'The sky positions are calculated, but cloud may hide these targets. Try a clearer night.' : 'Calculated sky positions. Check the weather before heading out.'}</p></div></div>
        <fieldset className="sky-gear" aria-label="Photography equipment"><legend>Your equipment</legend>{([['phone','Phone'],['phone_scope','Phone + telescope'],['smart_scope','Smart telescope']] as const).map(([gear,label])=><button type="button" key={gear} aria-pressed={photoGear===gear} onClick={()=>setPhotoGear(gear)}>{label}</button>)}</fieldset>
        {groupedPhotos.size ? <div className="sky-rows">{[...groupedPhotos.values()].map(group=><article className="sky-row sky-photo-row" key={group[0].id}><strong>{group[0].title}</strong>{group.map((photo,index)=><div className="sky-photo-window" key={photo.bestTime}><span>{index>0?'Alternative: ':''}{timeLabel(photo.bestTime)}</span><small>{photo.direction}{photo.altitude!==null?' · '+Math.round(photo.altitude)+'° above horizon':''}</small></div>)}</article>)}</div> : <p className="sky-empty">No suitable target calculated.</p>}
        {photoTips.length>0 && <details className="sky-photo-tips"><summary>Photography tips</summary>{photoTips.map(([tip,label])=><p key={tip}><strong>{label}</strong> {tip}</p>)}</details>}
        {forecast && <p className="sky-next"><Glyph name="clock" size={16}/>{clearer.length ? 'Clearer evenings: '+clearer.map(day=>localCalendar(day.date)).join(' · ') : 'No clearer evening in this forecast'}</p>}
      </div></details>
      <details className="sky-panel sky-secondary" open={!compact || tripsExpanded} onToggle={event=>{if (compact) setTripsExpanded(event.currentTarget.open)}}>
        <summary className="sky-secondary-summary"><IconTile name="pin"/><span>Places to research</span><span aria-hidden="true" className="sky-secondary-chevron"/></summary>
        <div className="sky-secondary-content"><div className="sky-section-head"><IconTile name="pin"/><div><h3>Places to research</h3><p>Listed dark-sky sites; straight-line distances only. Check access, weather and transport before travelling.</p></div></div>{trips.length ? <div className="sky-rows">{trips.map(site => <article className="sky-row sky-trip" key={site.id}><IconTile name="pin"/><div><strong>{site.name}</strong><small>{Math.round(site.distanceKm)} km away</small></div><a className="sky-route" href={directionsUrl(site, city, 'transit')} target="_blank" rel="noreferrer">Plan route <Glyph name="arrow" size={16}/></a></article>)}</div> : <p className="sky-empty">No nearby site in our directory. This does not mean there are no local observing places.</p>}</div></details>
    </div>}
  </div>
}
createRoot(document.getElementById('sky-root')!).render(<SkyReview />)
