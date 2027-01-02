import { useEffect, useMemo, useRef, useState, lazy, Suspense, type ReactNode, type FormEvent } from 'react'
import { liveQuery } from 'dexie'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Starfield } from './components/mobile/Starfield'
const FeedBriefing = lazy(() => import('./components/FeedBriefing').then(module => ({ default: module.FeedBriefing })))
const TripSuggestions = lazy(() => import('./components/TripSuggestions').then(module => ({ default: module.TripSuggestions })))
const ComponentWorkbench = lazy(() => import('./components/ComponentWorkbench').then(module => ({ default: module.ComponentWorkbench })))
import { matchesEquipment, type Equipment } from './lib/feedEquipment'
const SkillsTree = lazy(() => import('./components/SkillsTree').then(module => ({ default: module.SkillsTree })))
const LocationPicker = lazy(() => import('./components/LocationPicker').then(module => ({ default: module.LocationPicker })))
const AuthForm = lazy(() => import('./components/AuthForm').then(module => ({ default: module.AuthForm })))
import { useAppLocation } from './providers/useAppLocation'
import { useAuth, signOut } from './lib/auth'
import { type City } from './lib/cities'
import { db, type ObservationLogEntry, type SkyEvent } from './lib/db'
import { getEventsInRange, pullSkyEvents, pullObservations } from './lib/sync'
import { getTaggedEventIds, pullTaggedEvents, toggleEventTag } from './lib/eventTags'
import { categoryForKind, EVENT_CATEGORIES, GUIDE_KIND_IDS } from './lib/eventCategories'
import { isVisibleLocalEvent } from './lib/eventFilters'
import { eventLookaheadDays } from './lib/entitlementLimits'
import { pb } from './lib/pocketbase'
import { enqueueObservationRetry, flushSyncQueue } from './lib/syncQueue'
import { workspaceValue, setWorkspaceValue, syncWorkspaceState, workspacePending } from './lib/workspaceSync'
import { trackEvent } from './lib/analytics'
import { newsletterSignalProperties } from './lib/newsletterSignals'
import { DailyFocus } from './components/DailyFocus'
import { useEntitlementSync } from './providers/useEntitlementSync'
import { startPolarCheckout } from './lib/entitlement'
import { SKY_PASS_SUMMARY } from './lib/pricing'
import { PastCheckInSheet } from './components/mobile/PastCheckInSheet'
import { ToastProvider } from './components/mobile/Toast'
import { useEntryPhotoUrl } from './lib/useEntryPhotoUrl'
import { getPreferredEventTypes } from './lib/eventPreferences'
import { storeGear } from './lib/deepSkyTonight'
import { FeedMoreTonight } from './components/FeedMoreTonight'
import { SkyNavigationGuide } from './components/SkyNavigationGuide'
import type { DictionaryTarget } from './lib/objectDictionary'
import { MeteorShowerFeedCard, MeteorShowers } from './components/MeteorShowers'
import { changeSyncedTarget, isTargetSyncStorageChange, readSavedTargets, readSyncedTargetIDs, syncSavedTargets, toggleSavedTarget } from './lib/dictionarySavedTargets'
import { dictionaryTargetTransport } from './lib/dictionaryTargetTransport'

const ObjectDictionary = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.ObjectDictionary })))
const DictionaryTargetDetails = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.DictionaryTargetDetails })))
const SavedDictionaryTargets = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.SavedDictionaryTargets })))

type IconName = 'location' | 'feed' | 'collections' | 'calendar' | 'journal' | 'search' | 'account' | 'skills' | 'settings' | 'dictionary'
const paths: Record<IconName, string> = {
  location: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  dictionary: 'M4 20V4h7l1 2 1-2h7v16h-7l-1 2-1-2H4z M12 6v16 M7 8h2 M15 8h2',
  skills: 'M12 3v6 M5 14v6 M19 14v6 M5 14V9h14v5 M9 3h6',
  settings: 'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',
  feed: 'M5 5h14v14H5z',
  collections: 'M7 4h10v6H7z M4 14h6v6H4z M14 14h6v6h-6z',
  calendar: 'M4 6h16v14H4z M8 3v6 M16 3v6 M4 11h16',
  journal: 'M4 5h7v15H4z M14 5h6v15h-6z',
  search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  account: 'M20 21a8 8 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
}
function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
function JournalEntryCard({ entry }: { entry: ObservationLogEntry }) {
  const photoUrl = useEntryPhotoUrl(entry.photo)
  return <article className="journal-entry">
    <time dateTime={entry.observedAt}>{new Date(entry.observedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
    <h2>{entry.targetName || 'An observing night'}</h2>
    {entry.checkInKind === 'past' && <small className="journal-entry-kind">Past night</small>}
    {photoUrl && <img className="journal-entry-photo" src={photoUrl} alt="Photo attached to this journal entry" loading="lazy" />}
    {entry.note && <p>{entry.note}</p>}
    {entry.eventId && <small>Linked sky event</small>}
    <small>{entry.locationLabel}</small>
    {entry.reviewStatus === 'unsent' && <small className="journal-review-status">Waiting to send for review</small>}
    {entry.reviewStatus === 'pending' && <small className="journal-review-status">Awaiting review</small>}
  </article>
}
function Sheet({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    const viewport = window.visualViewport
    if (!viewport) return
    const updateViewport = () => {
      document.documentElement.style.setProperty('--atlas-visual-top', `${viewport.offsetTop}px`)
      document.documentElement.style.setProperty('--atlas-visual-height', `${viewport.height}px`)
    }
    updateViewport()
    viewport.addEventListener('resize', updateViewport)
    viewport.addEventListener('scroll', updateViewport)
    return () => {
      viewport.removeEventListener('resize', updateViewport)
      viewport.removeEventListener('scroll', updateViewport)
      document.documentElement.style.removeProperty('--atlas-visual-top')
      document.documentElement.style.removeProperty('--atlas-visual-height')
    }
  }, [])
  return <dialog ref={ref} className="sheet" aria-label={title} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}><header><h2>{title}</h2><button type="button" onClick={close} aria-label="Close">×</button></header>{children}</dialog>
}
const NAV_ITEMS: { to: string; name: string; icon: IconName }[] = [
  { to: '/app/hub', name: 'Feed', icon: 'feed' },
  { to: '/app/dictionary', name: 'Dictionary', icon: 'dictionary' },
  { to: '/app/showers', name: 'Meteor showers', icon: 'collections' },
  { to: '/app/journal', name: 'Journal', icon: 'journal' },
  { to: '/app/skills', name: 'Skills tree', icon: 'skills' },
  { to: '/app/settings', name: 'Settings', icon: 'settings' },
]
// Keep the workbench directly addressable in development without adding a
// development-only destination to the production-shaped primary navigation.
const NAV = NAV_ITEMS
const MOBILE_NAV = [
  { to: '/app/hub', name: 'Tonight', icon: 'feed' },
  { to: '/app/dictionary', name: 'Sky Guide', icon: 'dictionary' },
  { to: '/app/skills', name: 'Learn', icon: 'skills' },
  { to: '/app/journal', name: 'Journal', icon: 'journal' },
  { to: '/app/settings', name: 'Settings', icon: 'settings' },
] satisfies typeof NAV_ITEMS
const GEAR_OPTIONS: { value: Equipment; label: string }[] = [
  { value: 'eye', label: 'Naked eye' }, { value: 'binoculars', label: 'Binoculars' },
  { value: 'small', label: 'Small scope' }, { value: 'large', label: 'Large scope' },
]

function savedFeedGear(): Equipment {
  const feedGear = localStorage.getItem('atlas-feed-equipment')
  if (feedGear === 'eye' || feedGear === 'binoculars' || feedGear === 'small' || feedGear === 'large') return feedGear
  if (feedGear === 'telescope') return 'small'
  const deepSkyGear = localStorage.getItem('atlas-deep-sky-gear')
  if (deepSkyGear === 'eye' || deepSkyGear === 'binoculars' || deepSkyGear === 'small' || deepSkyGear === 'large') return deepSkyGear
  return 'eye'
}

function normalizeFeedGear(value: unknown): Equipment {
  if (value === 'binoculars' || value === 'small' || value === 'large') return value
  return value === 'telescope' ? 'small' : 'eye'
}

function Workspace() {
  useEntitlementSync()
  const { user } = useAuth()
  const { currentLocation: city, setManualLocation } = useAppLocation()
  const { pathname: rawPathname, search } = useLocation()
  const pathname = rawPathname.replace(/\/+$/, "") || "/"
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('atlas-sidebar-collapsed') === '1')
  const [equipment, setEquipment] = useState<Equipment>(savedFeedGear)
  const [events, setEvents] = useState<SkyEvent[]>([])
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [entries, setEntries] = useState<ObservationLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const [refreshState, setRefreshState] = useState({skyFailed: false, journalFailed: false})
  const [pending, setPending] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [locationOpen, setLocationOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  async function upgrade() {
    if (!user) { setAuthOpen(true); return }
    setCheckoutLoading(true)
    setCheckoutError('')
    try {
      const url = await startPolarCheckout()
      if (!url || new URL(url).protocol !== 'https:') throw new Error('Invalid checkout URL')
      window.location.assign(url)
    } catch {
      setCheckoutError('Could not open checkout. Please try again.')
      setCheckoutLoading(false)
    }
  }
  const [composeOpen, setComposeOpen] = useState(false)
  const [pastCheckInOpen, setPastCheckInOpen] = useState(false)
  const [detail, setDetail] = useState<SkyEvent | null>(null)
  const [calendarScope, setCalendarScope] = useState<'saved' | 'all'>('saved')
  const searchRef = useRef<HTMLInputElement>(null)
  const feedMoreRef = useRef<HTMLDetailsElement>(null)
  const [feedMoreOpen, setFeedMoreOpen] = useState(false)
  const [featuredTarget, setFeaturedTarget] = useState<SkyEvent | null>(null)
  const [preferredValues, setPreferredValues] = useState<string[]>([])
  const days = eventLookaheadDays(Boolean(user?.entitled))
  const scopeId = user?.id ?? 'local'
  const [objectDetail, setObjectDetail] = useState<DictionaryTarget | null>(null)
  const readTargetScope = (scope: string) => scope === 'local' ? readSavedTargets(scope) : readSyncedTargetIDs(scope)
  const [savedTargets, setSavedTargets] = useState(() => ({ scope: scopeId, ids: readTargetScope(scopeId) }))
  const targetIds = savedTargets.scope === scopeId ? savedTargets.ids : readTargetScope(scopeId)
  const syncTargets = useRef<() => void>(() => {})
  useEffect(() => {
    let mounted = true
    setObjectDetail(null)
    const refresh = () => { if (mounted) setSavedTargets({ scope: scopeId, ids: readTargetScope(scopeId) }) }
    const sync = () => {
      if (scopeId !== 'local' && navigator.onLine) {
        void syncSavedTargets(scopeId, dictionaryTargetTransport(scopeId)).catch(() => {}).finally(refresh)
      }
    }
    syncTargets.current = sync
    refresh()
    sync()
    const onStorage = (event: StorageEvent) => { if (isTargetSyncStorageChange(scopeId, event)) refresh() }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', sync)
    window.addEventListener('online', sync)
    const refreshTimer = window.setInterval(sync, 30_000)
    return () => {
      mounted = false
      syncTargets.current = () => {}
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', sync)
      window.removeEventListener('online', sync)
      window.clearInterval(refreshTimer)
    }
  }, [scopeId])
  function toggleDictionaryTarget(id: string) {
    try {
      const ids = scopeId === 'local' ? toggleSavedTarget(scopeId, id) : changeSyncedTarget(scopeId, id)
      setSavedTargets({ scope: scopeId, ids })
      syncTargets.current()
      setMessage('')
    } catch {
      setMessage('Could not save this change. Check whether this browser allows site storage.')
    }
  }
  const appliedLocation = useRef('')
  const [syncPending, setSyncPending] = useState(0)
  useEffect(() => {
    let active = true
    const refresh = () => { void getPreferredEventTypes().then(values => { if (active) setPreferredValues(values) }).catch(() => { if (active) setPreferredValues([]) }) }
    refresh()
    window.addEventListener('atlas:event-preferences-changed', refresh)
    return () => { active = false; window.removeEventListener('atlas:event-preferences-changed', refresh) }
  }, [scopeId])
  function chooseGear(next: Equipment) {
    setEquipment(next)
    localStorage.setItem('atlas-feed-equipment', next)
    storeGear(next)
    setWorkspaceValue(scopeId, 'preference:equipment', next)
    trackEvent('Equipment filter changed', { equipment: next })
  }
  function revealMoreTonight() {
    setFeedMoreOpen(true)
    requestAnimationFrame(() => feedMoreRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  useEffect(() => {
    const refresh = () => {
      setEquipment(normalizeFeedGear(workspaceValue<unknown>(scopeId, 'preference:equipment', savedFeedGear())))
      setCollapsed(workspaceValue<boolean>(scopeId, 'preference:sidebar', false))
      setSyncPending(workspacePending(scopeId))
      const place = workspaceValue<City | null>(scopeId, 'preference:location', null)
      const key = place ? `${scopeId}:${place.name}:${place.lat}:${place.lon}` : ''
      if (place && Number.isFinite(place.lat) && Number.isFinite(place.lon) && appliedLocation.current !== key) { appliedLocation.current = key; setManualLocation(place) }
    }
    refresh()
    const sync = () => { void syncWorkspaceState(scopeId); void flushSyncQueue() }
    sync()
    const timer = window.setInterval(() => { if (document.visibilityState !== 'visible') return; if (workspacePending(scopeId) > 0) void syncWorkspaceState(scopeId); void db.syncQueue.count().then(count => { if (count > 0) void flushSyncQueue() }) }, 30000)
    window.addEventListener('atlas:workspace-state', refresh)
    window.addEventListener('online', sync)
    window.addEventListener('focus', sync)
    return () => { window.clearInterval(timer); window.removeEventListener('atlas:workspace-state', refresh); window.removeEventListener('online', sync); window.removeEventListener('focus', sync) }
  }, [scopeId, setManualLocation])
  const category = new URLSearchParams(search).get('category')
  // Keep old shared /app/history links working while giving every observation
  // one player-facing home and one presentation.
  const view = pathname.startsWith('/app/showers') ? 'showers' : pathname === '/app/dictionary' ? 'dictionary' : pathname === '/app/events' ? 'collections' : pathname === '/app/calendar' ? 'calendar' : pathname === '/app/journal' || pathname === '/app/history' ? 'journal' : pathname === '/app/profile' || pathname === '/app/settings' ? 'account' : pathname === '/app/skills' ? 'skills' : pathname === '/app/inspect' && import.meta.env.DEV ? 'inspect' : 'feed'

  useEffect(() => {
    const subscription = liveQuery(() => db.observations.where('userId').equals(scopeId).reverse().sortBy('observedAt')).subscribe({ next: setEntries, error: () => setMessage('Could not read your saved journal.') })
    return () => subscription.unsubscribe()
  }, [scopeId])
  useEffect(() => {
    const connectionChanged = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) setRefreshVersion(value => value + 1)
    }
    window.addEventListener('online', connectionChanged)
    window.addEventListener('offline', connectionChanged)
    return () => { window.removeEventListener('online', connectionChanged); window.removeEventListener('offline', connectionChanged) }
  }, [])
  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        await flushSyncQueue().catch(() => {})
        const [sky, journal, tags] = await Promise.allSettled([pullSkyEvents(), pullObservations(), pullTaggedEvents()])
        const failed = (result: PromiseSettledResult<boolean>) => result.status === 'rejected' || !result.value
        if (active) setRefreshState({ skyFailed: failed(sky) || tags.status === 'rejected', journalFailed: failed(journal) })
        const now = new Date()
        const [rows, ids] = await Promise.all([
          getEventsInRange(now, new Date(now.getTime() + days * 86400000)),
          getTaggedEventIds(),
        ])
        if (!active) return
        setEvents(rows.filter(event => !GUIDE_KIND_IDS.has(event.kind) && isVisibleLocalEvent(event, city.lat, city.lon)))
        setSaved(ids)
      } catch {
        if (active) setMessage('Could not refresh your sky. Your saved data stays on this device. Try reloading.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [city.lat, city.lon, days, scopeId, refreshVersion])

  useEffect(() => { trackEvent('Workspace viewed', { view }); setQuery(view === 'dictionary' ? new URLSearchParams(search).get('target') ?? '' : ''); setMessage(''); setFeedMoreOpen(false); window.scrollTo(0, 0) }, [pathname, search, view])
  useEffect(() => {
    if (pathname === '/app/history') navigate({pathname:'/app/journal',search}, { replace: true })
  }, [pathname, search, navigate])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  const filtered = useMemo(() => events.filter(event => {
    if (!matchesEquipment(event.kind, equipment)) return false
    if (category && categoryForKind(event.kind)?.id !== category) return false
    if (view === 'calendar' && calendarScope === 'saved' && !saved.has(event.id)) return false
    return `${event.title} ${event.description}`.toLowerCase().includes(query.toLowerCase())
  }), [events, category, view, calendarScope, saved, query, equipment])
  const groups = useMemo(() => {
    const result = new Map<string, SkyEvent[]>()
    for (const event of filtered) {
      const ongoing = new Date(event.startsAt).getTime() <= Date.now() && new Date(event.endsAt).getTime() >= Date.now()
      const label = ongoing ? 'Happening now' : new Date(event.startsAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', timeZone: city.timeZone })
      result.set(label, [...(result.get(label) ?? []), event])
    }
    return [...result]
  }, [filtered, city.timeZone])

  async function toggleSave(event: SkyEvent) {
    setPending(event.id)
    try {
      await toggleEventTag(event.id, saved.has(event.id))
      trackEvent('Calendar event changed', { event_id: event.id, kind: event.kind, saved: !saved.has(event.id) })
      const newsletterSignal = newsletterSignalProperties(event.kind, saved.has(event.id) ? 'removed' : 'saved', 'calendar')
      if (newsletterSignal) trackEvent('Newsletter content signal', newsletterSignal)
      setSaved(await getTaggedEventIds())
    } catch {
      setMessage('Could not update your calendar. Please try again.')
    } finally { setPending(null) }
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    const note = String(data.get('note') ?? '').trim()
    if (!title) return
    setPending('journal')
    try {
      const entry: ObservationLogEntry = { id: crypto.randomUUID(), userId: scopeId, observedAt: new Date().toISOString(), targetName: title, note, locationLabel: city.name }
      await db.transaction('rw', db.observations, db.syncQueue, async () => {
        await db.observations.put(entry)
        if (pb.authStore.isValid && pb.authStore.record?.id === scopeId) await enqueueObservationRetry(entry.id)
      })
      if (pb.authStore.record?.id === scopeId) void flushSyncQueue()
      trackEvent('Journal entry saved', { has_note: Boolean(note), signed_in: Boolean(user) })
      setComposeOpen(false)
    } catch { setMessage('Could not finish saving your note. Please check your journal before trying again.') }
    finally { setPending(null) }
  }

  async function refreshJournal() {
    const notes = await db.observations.where('userId').equals(scopeId).reverse().sortBy('observedAt')
    setEntries(notes)
  }

  const title = view === 'showers' ? 'Meteor showers' : view === 'dictionary' ? 'Sky Dictionary' : view === 'collections' ? 'Collections' : view === 'calendar' ? 'Calendar' : view === 'journal' ? 'Journal' : view === 'account' ? 'Settings' : view === 'skills' ? 'Skills tree' : view === 'inspect' ? 'Component workbench' : EVENT_CATEGORIES.find(item => item.id === category)?.label ?? 'Feed'
  const scopedEntries = entries.filter(entry => entry.userId === scopeId)
  const journalPending = user ? scopedEntries.filter(entry => !entry.remoteId).length : 0
  const refreshFailed = view === 'journal' ? refreshState.journalFailed : refreshState.skyFailed
  const showSyncStatus = ['feed', 'journal', 'calendar', 'collections'].includes(view) && (!online || refreshFailed || (view === 'journal' && (journalPending > 0 || !user)))
  const journalEntries = scopedEntries.filter(entry => `${entry.targetName} ${entry.note} ${entry.locationLabel}`.toLowerCase().includes(query.toLowerCase()))
  const journalMonths = new Map<string, ObservationLogEntry[]>()
  for (const entry of journalEntries) {
    const month = new Date(entry.observedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    journalMonths.set(month, [...(journalMonths.get(month) ?? []), entry])
  }

  return <div className={`atlas-workspace${collapsed ? ' rail-collapsed' : ''}`}>
    <div className="workspace-stars"><Starfield dark palette="mono" motion="static" density={110} /></div>
    <nav className="workspace-mobile-nav" aria-label="Primary mobile">
      {MOBILE_NAV.map(item => <NavLink key={item.to} to={item.to} className={({ isActive }) => `mobile-rail-button rail-${item.icon}${isActive ? ' active' : ''}`}><Icon name={item.icon} /><span>{item.name}</span></NavLink>)}
    </nav>
    <nav className="workspace-rail" aria-label="Primary">
      <NavLink to="/app/hub" className="workspace-mark" aria-label="Atlas home">Atlas</NavLink>
      <button type="button" className="rail-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => { trackEvent('Sidebar toggled', { collapsed: !collapsed }); setCollapsed(!collapsed); localStorage.setItem('atlas-sidebar-collapsed', collapsed ? '0' : '1'); setWorkspaceValue(scopeId, 'preference:sidebar', !collapsed) }}>{collapsed ? '›' : '‹'}<span className="rail-label">Collapse</span></button>
      <div className="rail-pages">{NAV.map(item => <NavLink key={item.to} to={item.to} title={item.name} aria-label={item.name} className={({ isActive }) => `rail-button rail-${item.icon}${isActive ? ' active' : ''}`}><Icon name={item.icon} /><span className="rail-label">{item.name}</span></NavLink>)}</div>

    </nav>
    <Suspense fallback={<p className="empty-state" role="status">Loading…</p>}><main className={`workspace-document ${view === 'collections' ? 'workspace-document-wide' : ''}${view === 'feed' ? ' tonight-document' : ''}`}>
      <div className="document-tools"><button className="workspace-location" type="button" onClick={() => setLocationOpen(true)}><Icon name="location"/><span>{city.name}</span>{' '}<span aria-hidden="true">⌄</span></button>{view !== 'dictionary' && <label className="document-search"><Icon name="search" /><input ref={searchRef} type="search" aria-label="Search" placeholder="Search" value={query} onChange={event => setQuery(event.target.value)} /></label>}</div>
      <header className="document-heading"><h1>{view === 'feed' && !category ? <><span className="desktop-feed-title">Feed</span><span className="mobile-feed-title">Tonight</span></> : title}</h1>{view === 'journal' && <div className="journal-actions"><button type="button" className="quiet-button" onClick={() => setComposeOpen(true)}>Add entry</button><button type="button" className="quiet-button" onClick={() => setPastCheckInOpen(true)}>Check in to a past night</button></div>}</header>
      {view === 'dictionary' && <label className="dictionary-search">
        <Icon name="search" /><input ref={searchRef} type="search" aria-label="Search the Sky Dictionary" placeholder="Search names, aliases or constellations" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      {message && <p className="workspace-message" role="status">{message}</p>}
      {showSyncStatus && <div className="workspace-message"><p role="status">{!online ? 'You’re offline. Showing saved data on this device.' : refreshFailed ? (view === 'journal' ? 'Could not refresh your journal. Showing saved entries.' : 'Could not refresh your sky. Showing available saved or fallback events.') : null}{view === 'journal' && (journalPending > 0 ? ` ${journalPending} journal ${journalPending === 1 ? 'entry' : 'entries'} saved on this device, waiting to sync.` : !user ? ' Your journal is kept on this device. Sign in to sync across devices.' : '')}</p>{online && (refreshFailed || journalPending > 0) && <button type="button" className="quiet-button" disabled={loading} onClick={() => setRefreshVersion(value => value + 1)}>{loading ? 'Refreshing…' : 'Retry refresh'}</button>}</div>}
      {view === 'showers' ? <MeteorShowers place={city} selectedId={pathname.split('/')[3]} /> : view === 'dictionary' ? <><NavLink className="quiet-button dictionary-showers-link" to="/app/showers">Meteor showers</NavLink><ObjectDictionary city={city} locationKnown={city.source !== 'default'} query={query} saved={targetIds} onOpen={setObjectDetail} /></> : view === 'inspect' ? <ComponentWorkbench city={city} /> : view === 'skills' ? <SkillsTree entries={scopedEntries} userId={scopeId} /> : view === 'collections' ? <div className="collection-grid">{EVENT_CATEGORIES.filter(item => item.id !== 'guides' && item.label.toLowerCase().includes(query.toLowerCase())).map(item => {
        const count = events.filter(event => item.kinds.includes(event.kind)).length
        return <button type="button" className="collection-tile" key={item.id} onClick={() => navigate(`/app/hub?category=${item.id}`)}><strong>{item.label}</strong><footer><span className="tile-mark" aria-hidden="true">✦</span><span>{count} {count === 1 ? 'event' : 'events'}</span></footer></button>
      })}</div> : view === 'account' ? <section className="account-content"><h2>{user ? user.email : 'A space for your sky'}</h2><p>{user ? 'Your calendar and journal are connected to your account.' : 'Explore the sky and keep notes on this device. Sign in to keep your observations across devices.'}</p><button type="button" className="quiet-button" onClick={() => user ? signOut() : setAuthOpen(true)}>{user ? 'Sign out' : 'Sign in / create account'}</button><section><h2>Sky Pass</h2>{user?.entitled ? <p>Sky Pass is active on your account.</p> : <><p>{SKY_PASS_SUMMARY}</p><button type="button" className="quiet-button" disabled={checkoutLoading} onClick={() => void upgrade()}>{checkoutLoading ? 'Opening checkout…' : user ? 'Upgrade to Sky Pass' : 'Sign in to upgrade'}</button>{checkoutError && <p role="alert">{checkoutError}</p>}</>}</section><section><h2>Sync</h2><p>{!user ? 'Sign in to sync your journal, lessons and preferences across devices.' : syncPending ? `${syncPending} workspace changes waiting to sync.` : journalPending ? `${journalPending} journal entries waiting to sync.` : 'No workspace changes waiting. Journal retries run on reconnect.'}</p></section><section><h2>Location</h2><p>{city.name}</p><button type="button" className="text-button" onClick={() => setLocationOpen(true)}>Change location</button></section></section> : view === 'journal' ? <section className="journal-list" aria-label="Observation history"><p className="document-intro">Your observing nights, in order. Photos and past-night check-ins stay with each entry.</p>{journalEntries.length === 0 ? <p className="empty-state">{query ? 'No observations match your search.' : 'No entries yet. Start with something you noticed tonight.'}</p> : [...journalMonths].map(([month, monthEntries]) => <section className="journal-month" key={month}><h2>{month}</h2>{monthEntries.map(entry => <JournalEntryCard entry={entry} key={entry.id} />)}</section>)}</section> : <>
        {view === 'feed' ? <>
          {city.source === 'default' ? <section className="daily-focus" aria-label="Choose your observing location">
            <div className="briefing-heading"><h2>See your sky tonight</h2></div>
            <p>Choose where you’ll be observing to get a real target, direction, viewing time and local weather.</p>
            <div className="focus-actions"><button type="button" className="quiet-button" onClick={() => setLocationOpen(true)}>Choose observing location</button><NavLink className="text-button" to="/app/dictionary">Browse sky objects</NavLink></div>
          </section> : <>
            <DailyFocus city={city} equipment={equipment} onRecommendation={setFeaturedTarget} onOpenTarget={setDetail} onShowMore={revealMoreTonight} />
            <MeteorShowerFeedCard place={city} onOpen={id => navigate(`/app/showers/${id}`)} />
          </>}
          <div className="equipment-filter" role="group" aria-label="Your gear">{GEAR_OPTIONS.map(({ value, label }) => <button type="button" key={value} aria-pressed={equipment === value} onClick={() => chooseGear(value)}>{label}</button>)}</div>
          {targetIds.length > 0 && <SavedDictionaryTargets ids={targetIds} city={city} onOpen={setObjectDetail} />}
          {city.source !== 'default' && <><FeedBriefing city={city} equipment={equipment} catalogueKey={events.map(event => `${event.id}:${event.updatedAt}`).join('|')} />
          <details ref={feedMoreRef} className="feed-more" id="feed-more" open={feedMoreOpen} onToggle={event => setFeedMoreOpen(event.currentTarget.open)}>
            <summary>More targets and events <span>{loading ? 'Loading…' : 'Explore the rest of tonight’s sky'}</span></summary>
            {feedMoreOpen && <>
              {targetIds.length > 0 && <SavedDictionaryTargets ids={targetIds} city={city} onOpen={setObjectDetail} extended />}
              <FeedMoreTonight city={city} equipment={equipment} events={filtered} featuredTarget={featuredTarget} preferredValues={preferredValues} query={query} saved={saved} pending={pending} onOpen={event => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); setDetail(event) }} onToggleSave={event => void toggleSave(event)} />
              <SkyNavigationGuide />
              <TripSuggestions city={city} entitled={Boolean(user?.entitled)} onUpgrade={() => void upgrade()} />
            </>}
          </details></>}
        </> : <>
        <div className="equipment-filter" role="group" aria-label="Viewing equipment">{GEAR_OPTIONS.map(({ value, label }) => <button type="button" key={value} aria-pressed={equipment === value} onClick={() => chooseGear(value)}>{label}</button>)}</div>
        <h2 className="upcoming-heading">{view === 'calendar' ? 'Saved nights' : 'Coming up'}</h2>
        <div className="document-filter">{view === 'calendar' ? <><button type="button" aria-pressed={calendarScope === 'saved'} onClick={() => setCalendarScope('saved')}>Saved events</button><button type="button" aria-pressed={calendarScope === 'all'} onClick={() => setCalendarScope('all')}>All events</button></> : <button type="button" onClick={() => navigate('/app/events')}>{category ? 'All collections' : 'Collections'} <span aria-hidden="true">⌄</span></button>}</div>
        {loading && <p className="empty-state" role="status">Loading your sky…</p>}
        {!loading && groups.length === 0 && <p className="empty-state">{query ? 'No events match your search.' : view === 'calendar' && calendarScope === 'saved' ? 'Nothing saved yet. Add an event from your feed.' : 'No scheduled events in this window. Try another location or check back later.'}</p>}
        {groups.map(([label, rows]) => <section className="event-section" key={label}><h2>{label}</h2>{rows.map(event => <article className="feed-entry" key={event.id}><p className="feed-entry-category">{categoryForKind(event.kind)?.label}</p><button type="button" className="event-open" onClick={() => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); const newsletterSignal = newsletterSignalProperties(event.kind, 'opened', 'event-feed'); if (newsletterSignal) trackEvent('Newsletter content signal', newsletterSignal); setDetail(event) }}>{event.title}</button>{event.imageUrl && <img className="feed-event-image" src={event.imageUrl} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} />}<div className="event-data"><time dateTime={event.startsAt}>{new Date(event.startsAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone })}</time><span>{event.target}</span><span>{event.endsAt && new Date(event.endsAt) > new Date(event.startsAt) ? `Until ${new Date(event.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: city.timeZone })}` : ''}</span></div><footer><button type="button" className="text-button" onClick={() => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); const newsletterSignal = newsletterSignalProperties(event.kind, 'opened', 'event-feed'); if (newsletterSignal) trackEvent('Newsletter content signal', newsletterSignal); setDetail(event) }}>Viewing details</button><button type="button" className="quiet-button" aria-label={`${saved.has(event.id) ? 'Remove' : 'Add'} ${event.title} ${saved.has(event.id) ? 'from' : 'to'} calendar`} disabled={pending !== null} onClick={() => void toggleSave(event)}>{pending === event.id ? 'Saving…' : saved.has(event.id) ? 'Remove from calendar' : 'Add to calendar'}</button></footer></article>)}</section>)}
        </>}
      </>}
    </main></Suspense>
    {locationOpen && <Sheet title="Your location" close={() => setLocationOpen(false)}><Suspense fallback={<p role="status">Loading location search…</p>}><LocationPicker onSelect={place => { setManualLocation(place); setWorkspaceValue(scopeId, 'preference:location', place); setLocationOpen(false) }} /></Suspense></Sheet>}
    {objectDetail && <Sheet title={objectDetail.name} close={() => setObjectDetail(null)}><Suspense fallback={<p role="status">Loading target…</p>}><DictionaryTargetDetails target={objectDetail} city={city} locationKnown={city.source !== 'default'} saved={targetIds.includes(objectDetail.id)} onToggle={() => toggleDictionaryTarget(objectDetail.id)} /></Suspense>{message && <p role="alert">{message}</p>}</Sheet>}
    {detail && <Sheet title={detail.title} close={() => setDetail(null)}><p className="detail-date">{new Date(detail.startsAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short', timeZone: city.timeZone })}</p>{detail.imageUrl && <img className="detail-image" src={detail.imageUrl} alt="" />}<p className="detail-description">{detail.description || 'Viewing details will appear here as they become available.'}</p>{['bright_star', 'deep_sky', 'telescope_target'].includes(detail.kind) && <><p className="data-note">{detail.content || 'Use the suggested time and direction to plan your observation.'}</p><SkyNavigationGuide />{/^(bright-star|binocular-target|telescope-target|deep-sky)-/.test(detail.id) && <button type="button" className="quiet-button" onClick={() => { setDetail(null); navigate(`/app/dictionary?target=${encodeURIComponent(detail.title)}`) }}>Look up in Sky Guide</button>}</>}<button type="button" className="quiet-button" disabled={pending !== null} onClick={() => void toggleSave(detail)}>{saved.has(detail.id) ? 'Remove from calendar' : 'Add to calendar'}</button></Sheet>}
    {composeOpen && <Sheet title="New journal entry" close={() => setComposeOpen(false)}><form onSubmit={event => void addNote(event)}><label>What did you observe?<input name="title" required maxLength={200} /></label><label>Notes<textarea name="note" rows={6} maxLength={10000} /></label><button type="submit" className="quiet-button" disabled={pending !== null}>{pending === 'journal' ? 'Saving…' : 'Save entry'}</button></form></Sheet>}
    <PastCheckInSheet open={pastCheckInOpen} onClose={() => setPastCheckInOpen(false)} currentLocation={city} onUpgradeClick={() => { setPastCheckInOpen(false); navigate('/app/settings') }} onSaved={() => void refreshJournal()} />
    {authOpen && <Sheet title="Your Atlas account" close={() => setAuthOpen(false)}><Suspense fallback={<p role="status">Loading sign in…</p>}><AuthForm source="workspace" onSignedIn={() => setAuthOpen(false)} onSignedUp={() => setAuthOpen(false)} /></Suspense></Sheet>}
  </div>
}

function ReturnToHub() {
  const { search } = useLocation()
  return <Navigate to={{pathname: "/app/hub", search}} replace />
}

export default function App() {
  return <ToastProvider><Routes><Route path="/app/*" element={<Workspace />} /><Route path="/tonight" element={<Navigate to="/app/hub" replace />} /><Route path="*" element={<ReturnToHub />} /></Routes></ToastProvider>
}
