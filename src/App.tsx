import { useEffect, useLayoutEffect, useMemo, useRef, useState, lazy, Suspense, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Starfield } from './components/mobile/Starfield'
const FeedBriefing = lazy(() => import('./components/FeedBriefing').then(module => ({ default: module.FeedBriefing })))
const TripSuggestions = lazy(() => import('./components/TripSuggestions').then(module => ({ default: module.TripSuggestions })))
const ComponentWorkbench = lazy(() => import('./components/ComponentWorkbench').then(module => ({ default: module.ComponentWorkbench })))
import { matchesEquipment, type Equipment } from './lib/feedEquipment'
import { eventFeedImage } from './lib/feedImages'
import { formatEventCopy } from './lib/eventCopy'
import { dateKeyInZone, feedDayInfo, groupFeedEvents } from './lib/feedNewsletter'
import { featuredMeteorShower } from './lib/meteorShowers.mjs'
import { FeedCover } from './components/FeedCover'
import { FeedDayHeader } from './components/FeedDayHeader'
import { FeedNewsCard } from './components/FeedNewsCard'
const SkillsTree = lazy(() => import('./components/SkillsTree').then(module => ({ default: module.SkillsTree })))
const LocationPicker = lazy(() => import('./components/LocationPicker').then(module => ({ default: module.LocationPicker })))
const AuthForm = lazy(() => import('./components/AuthForm').then(module => ({ default: module.AuthForm })))
const PastCheckInSheet = lazy(() => import('./components/mobile/PastCheckInSheet').then(module => ({ default: module.PastCheckInSheet })))
const FeedMoreTonight = lazy(() => import('./components/FeedMoreTonight').then(module => ({ default: module.FeedMoreTonight })))
const SkyNavigationGuide = lazy(() => import('./components/SkyNavigationGuide').then(module => ({ default: module.SkyNavigationGuide })))
const WorldwideFeed = lazy(() => import('./components/WorldwideFeed').then(module => ({ default: module.WorldwideFeed })))

// Warm the sign-in chunk and Clerk's connection after the first paint instead
// of making the click pay for both downloads. Safe to call more than once.
function prewarmAuthExperience() {
  void import('./components/AuthForm')
  if (document.querySelector('link[data-atlas-clerk-preconnect]')) return
  const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined
  if (!key) return
  try {
    const host = atob(key.replace(/^pk_(live|test)_/, '')).replace(/\$$/, '')
    if (!/^[a-z0-9.-]+$/i.test(host)) return
    const link = document.createElement('link')
    link.rel = 'preconnect'
    link.href = `https://${host}`
    link.crossOrigin = 'anonymous'
    link.dataset.atlasClerkPreconnect = 'true'
    document.head.appendChild(link)
  } catch {
    // A malformed key is reported by Clerk when the form opens.
  }
}

function SheetLoading({ label }: { label: string }) {
  return <div className="az-sheet-loading-backdrop"><div className="az-sheet-loading" role="status">{label}</div></div>
}
import { useAppLocation } from './providers/useAppLocation'
import { useAuth, signOut } from './lib/auth'
import { type City } from './lib/cities'
import { db, type ObservationLogEntry, type SkyEvent } from './lib/db'
import { getEventsInRange, pullSkyEvents, pullObservations } from './lib/sync'
import { getTaggedEventIds, pullTaggedEvents, toggleEventTag } from './lib/eventTags'
import { categoryForKind, EVENT_CATEGORIES, GUIDE_KIND_IDS } from './lib/eventCategories'
import { isVisibleLocalEvent } from './lib/eventFilters'
import { eventLookaheadDays } from './lib/entitlementLimits'
import { computeWorldwideSources, isGeneratedWorldwideEventId, mergeWorldwideEvents, type WorldwideSources } from './lib/worldwideFlagships.mjs'
import { flushSyncQueue } from './lib/syncQueue'
import { shareObservation, unshareObservation, shareUrlForRemoteId } from './lib/sharing'
import { JournalView } from './components/JournalView'
import { JournalEntrySheet } from './components/JournalEntrySheet'
import { EventGuide } from './components/EventGuide'
import { workspaceValue, setWorkspaceValue, syncWorkspaceState, workspacePending } from './lib/workspaceSync'
import { trackEvent } from './lib/analytics'
import { newsletterSignalProperties } from './lib/newsletterSignals'
import { DailyFocus } from './components/DailyFocus'
import { useEntitlementSync } from './providers/useEntitlementSync'
import { startPolarCheckout } from './lib/entitlement'
import { SKY_PASS_SUMMARY } from './lib/pricing'
import { ToastProvider } from './components/mobile/Toast'
import { getPreferredEventTypes } from './lib/eventPreferences'
import { storeGear } from './lib/deepSkyTonight'
import type { DictionaryTarget } from './lib/objectDictionary'
import { MeteorShowerFeedCard, MeteorShowers } from './components/MeteorShowers'
import { changeSyncedTarget, isTargetSyncStorageChange, readSavedTargets, readSyncedTargetIDs, syncSavedTargets, toggleSavedTarget } from './lib/dictionarySavedTargets'
import { dictionaryTargetTransport } from './lib/dictionaryTargetTransport'

const ObjectDictionary = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.ObjectDictionary })))
const DictionaryTargetDetails = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.DictionaryTargetDetails })))
const SavedDictionaryTargets = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.SavedDictionaryTargets })))

type IconName = 'feed' | 'collections' | 'calendar' | 'journal' | 'search' | 'account' | 'skills' | 'settings' | 'dictionary' | 'showers'
const paths: Record<IconName, string> = {
  showers: 'M12 3l1.6 5.1L19 10l-5.4 1.9L12 17l-1.6-5.1L5 10l5.4-1.9z M18.5 15.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6z',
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
function CategoryEventCard({ event, timeZone, saved, pending, onOpen, onToggleSave }: { event: SkyEvent; timeZone: string; saved: boolean; pending: boolean; onOpen: () => void; onToggleSave: () => void }) {
  const startsAt = new Date(event.startsAt)
  const endsAt = new Date(event.endsAt)
  const ongoing = startsAt.getTime() <= Date.now() && endsAt.getTime() >= Date.now()
  const utc = timeZone === 'UTC'
  const endDate = endsAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })
  const badge = ongoing ? `Until ${endDate}` : startsAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })
  return <article className="feed-suggestion news-card">
    <div className="news-cover-wrap">
      <FeedCover image={eventFeedImage(event)} className="news-cover" />
      <time className="news-date-badge" dateTime={ongoing ? (event.endsAt || event.startsAt) : event.startsAt}>{badge}</time>
    </div>
    <div className="news-card-body">
      <div className="feed-suggestion-kicker">
        <span>{categoryForKind(event.kind)?.label ?? 'Sky event'}</span>
        {ongoing
          ? <time className="feed-relevant" dateTime={event.endsAt || event.startsAt}>Happening now</time>
          : <time dateTime={event.startsAt}>{startsAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone })}{utc ? ' UTC' : ''}</time>}
      </div>
      <h3 className="news-title"><button type="button" className="feed-suggestion-title" onClick={onOpen}>{event.title}</button></h3>
      <p>{formatEventCopy(event.description || 'Viewing details will appear here as they become available.', timeZone)}</p>
      <footer>
        <button type="button" className="text-button" onClick={onOpen}>Details</button>
        <button type="button" className="quiet-button" aria-label={`${saved ? 'Remove' : 'Add'} ${event.title} ${saved ? 'from' : 'to'} calendar`} disabled={pending} onClick={onToggleSave}>{saved ? 'Saved' : 'Add to calendar'}</button>
      </footer>
    </div>
  </article>
}
function EventDetailCover({ event }: { event: SkyEvent }) {
  const image = eventFeedImage(event)
  return <><FeedCover image={image} className="detail-image" /><p className="detail-image-credit">{image.credit} · {image.license}</p></>
}
function useCompactHeader() {
  const media = '(max-width: 900px)'
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(media).matches)
  useEffect(() => {
    const query = window.matchMedia(media)
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return compact
}
function Sheet({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog?.showModal()
    const viewport = window.visualViewport
    const updateViewport = () => {
      document.documentElement.style.setProperty('--atlas-visual-top', `${viewport?.offsetTop ?? 0}px`)
      document.documentElement.style.setProperty('--atlas-visual-height', `${viewport?.height ?? window.innerHeight}px`)
    }
    updateViewport()
    viewport?.addEventListener('resize', updateViewport)
    viewport?.addEventListener('scroll', updateViewport)
    window.addEventListener('resize', updateViewport)
    return () => {
      viewport?.removeEventListener('resize', updateViewport)
      viewport?.removeEventListener('scroll', updateViewport)
      window.removeEventListener('resize', updateViewport)
      document.documentElement.style.removeProperty('--atlas-visual-top')
      document.documentElement.style.removeProperty('--atlas-visual-height')
      // A native dialog makes the page inert until it closes, so focusing the
      // trigger before close() is ignored and focus falls back to <body>.
      // Use the element captured at setup: React clears ref.current before
      // passive cleanup runs on unmount.
      if (dialog?.open) dialog.close()
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])
  return <dialog ref={ref} className="sheet" aria-label={title} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}><header><h2>{title}</h2><button type="button" onClick={close} aria-label="Close">×</button></header>{children}</dialog>
}
const NAV_ITEMS: { to: string; name: string; icon: IconName }[] = [
  { to: '/app/hub', name: 'Feed', icon: 'feed' },
  { to: '/app/dictionary', name: 'Dictionary', icon: 'dictionary' },
  { to: '/app/events', name: 'Collections', icon: 'collections' },
  { to: '/app/calendar', name: 'Calendar', icon: 'calendar' },
  { to: '/app/showers', name: 'Meteor showers', icon: 'showers' },
  { to: '/app/journal', name: 'Journal', icon: 'journal' },
  { to: '/app/skills', name: 'Skills tree', icon: 'skills' },
  { to: '/app/settings', name: 'Settings', icon: 'settings' },
]
// Keep the workbench directly addressable in development without adding a
// development-only destination to the production-shaped primary navigation.
const NAV = NAV_ITEMS
const GEAR_OPTIONS: { value: Equipment; label: string }[] = [
  { value: 'eye', label: 'Naked eye' }, { value: 'binoculars', label: 'Binoculars' }, { value: 'telescope', label: 'Telescope' },
]

function normalizeFeedGear(value: unknown): Equipment {
  if (value === 'binoculars') return 'binoculars'
  if (value === 'telescope' || value === 'small' || value === 'large') return 'telescope'
  return 'eye'
}

function savedFeedGear(): Equipment {
  const feedGear = normalizeFeedGear(localStorage.getItem('atlas-feed-equipment'))
  if (localStorage.getItem('atlas-feed-equipment')) return feedGear
  return normalizeFeedGear(localStorage.getItem('atlas-deep-sky-gear'))
}

function Workspace() {
  useEntitlementSync()
  const { user } = useAuth()
  const { currentLocation: city, setManualLocation } = useAppLocation()
  const hasLocation = city.source !== 'default'
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('atlas-sidebar-collapsed') === '1')
  const compactHeader = useCompactHeader()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [equipment, setEquipment] = useState<Equipment>(savedFeedGear)
  const [events, setEvents] = useState<SkyEvent[]>([])
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [entries, setEntries] = useState<ObservationLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [locationOpen, setLocationOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(prewarmAuthExperience, 1800)
    return () => window.clearTimeout(timer)
  }, [])
  function openAuth() { prewarmAuthExperience(); setAuthOpen(true) }
  async function upgrade() {
    if (!user) { openAuth(); return }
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
  const [journalEditor, setJournalEditor] = useState<{ entry: ObservationLogEntry | null } | null>(null)
  const [pastCheckInOpen, setPastCheckInOpen] = useState(false)
  const [detail, setDetail] = useState<SkyEvent | null>(null)
  const [calendarScope, setCalendarScope] = useState<'saved' | 'all'>('saved')
  const searchRef = useRef<HTMLInputElement>(null)
  const feedMoreRef = useRef<HTMLDetailsElement>(null)
  const [feedMoreOpen, setFeedMoreOpen] = useState(false)
  const [featuredTarget, setFeaturedTarget] = useState<SkyEvent | null>(null)
  const [worldwideSources, setWorldwideSources] = useState<WorldwideSources | null>(null)
  const [preferredValues, setPreferredValues] = useState<string[]>([])
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const mobileMenuPanelRef = useRef<HTMLDivElement>(null)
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
    // The deep-sky planner keeps four internal profiles; Telescope maps to its
    // standard small-scope profile, matching defaultGearFromEquipment.
    storeGear(next === 'telescope' ? 'small' : next)
    setWorkspaceValue(scopeId, 'preference:equipment', next)
    trackEvent('Equipment filter changed', { equipment: next })
  }
  function revealMoreTonight() {
    setFeedMoreOpen(true)
    requestAnimationFrame(() => feedMoreRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  function closeMobileMenu(restoreFocus = true) {
    setMobileMenuOpen(false)
    if (restoreFocus) requestAnimationFrame(() => mobileMenuButtonRef.current?.focus())
  }
  useLayoutEffect(() => {
    if (!mobileMenuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const panel = mobileMenuPanelRef.current
    const nav = panel?.parentElement
    const main = nav?.parentElement
    const inerted: HTMLElement[] = []
    const setInert = (element: Element) => {
      if (!(element instanceof HTMLElement) || element.inert) return
      element.inert = true
      inerted.push(element)
    }
    if (nav && main) {
      for (const child of main.children) if (child !== nav) setInert(child)
      for (const child of nav.children) if (child !== panel && !child.classList.contains('mobile-menu-backdrop')) setInert(child)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMobileMenuOpen(false)
        requestAnimationFrame(() => mobileMenuButtonRef.current?.focus())
        return
      }
      if (event.key !== 'Tab') return
      if (!panel) return
      const items = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')]
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    panel?.querySelector<HTMLAnchorElement>('a')?.focus()
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      for (const element of inerted) element.inert = false
    }
  }, [mobileMenuOpen])
  useEffect(() => {
    if (!compactHeader) setMobileMenuOpen(false)
  }, [compactHeader])
  useEffect(() => {
    setMobileMenuOpen(open => {
      if (open) requestAnimationFrame(() => mobileMenuButtonRef.current?.focus())
      return false
    })
    // Route transitions (including browser back/forward) close the menu.
  }, [pathname])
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
  const activeCategory = EVENT_CATEGORIES.find(item => item.id === category) ?? null
  // Keep old shared /app/history links working while giving every observation
  // one player-facing home and one presentation.
  const view = pathname.startsWith('/app/showers') ? 'showers' : pathname === '/app/dictionary' ? 'dictionary' : pathname === '/app/events' ? 'collections' : pathname === '/app/calendar' ? 'calendar' : pathname === '/app/journal' || pathname === '/app/history' ? 'journal' : pathname === '/app/profile' || pathname === '/app/settings' ? 'account' : pathname === '/app/skills' ? 'skills' : pathname === '/app/inspect' && import.meta.env.DEV ? 'inspect' : 'feed'

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        await Promise.allSettled([pullSkyEvents(), pullObservations(), pullTaggedEvents()])
        const now = new Date()
        const [rows, ids, notes] = await Promise.all([
          getEventsInRange(now, new Date(now.getTime() + days * 86400000)),
          getTaggedEventIds(),
          db.observations.where('userId').equals(scopeId).reverse().sortBy('observedAt'),
        ])
        if (!active) return
        setEvents(rows.filter(event => {
          if (GUIDE_KIND_IDS.has(event.kind)) return false
          // Without a chosen location, show only events that apply everywhere.
          // Never filter by the placeholder coordinates behind "Location not set".
          if (!hasLocation) return event.latitude == null || event.longitude == null
          return isVisibleLocalEvent(event, city.lat, city.lon)
        }))
        setSaved(ids)
        setEntries(notes)
      } catch {
        if (active) setMessage('Could not refresh your sky. Your saved data stays on this device. Try reloading.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [city.lat, city.lon, days, scopeId, hasLocation])

  useEffect(() => { trackEvent('Workspace viewed', { view }); setQuery(''); setMessage(''); setFeedMoreOpen(false); window.scrollTo(0, 0) }, [pathname, search, view])
  useEffect(() => {
    if (pathname === '/app/history') navigate('/app/journal', { replace: true })
  }, [pathname, navigate])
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

  useEffect(() => {
    if (hasLocation) { setWorldwideSources(null); return }
    let active = true
    // Let the first paint land before the ephemeris scan (~70–120 ms).
    const timer = window.setTimeout(() => {
      void computeWorldwideSources({ now: new Date() })
        .then(sources => { if (active) setWorldwideSources(sources) })
        .catch(() => { if (active) setWorldwideSources({ generatedAt: Date.now(), flagships: [], other: [] }) })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [hasLocation])
  const worldwide = useMemo(
    () => worldwideSources && !hasLocation ? mergeWorldwideEvents(worldwideSources, events) : { flagships: [], other: [] },
    [worldwideSources, events, hasLocation],
  )
  // Without a location, worldwide calendar rows (computed once, merged with
  // the catalogue) feed every browse surface, not only the Feed.
  const displayEvents = useMemo(() => {
    if (hasLocation) return events
    const seen = new Set(events.map(event => event.id))
    const merged = [...events]
    for (const event of [...worldwide.flagships, ...worldwide.other]) {
      if (seen.has(event.id)) continue
      seen.add(event.id)
      merged.push(event)
    }
    return merged.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  }, [hasLocation, events, worldwide])
  const displayTimeZone = hasLocation ? (city.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone) : 'UTC'
  const filtered = useMemo(() => displayEvents.filter(event => {
    if (!matchesEquipment(event.kind, equipment)) return false
    if (activeCategory && categoryForKind(event.kind)?.id !== activeCategory.id) return false
    if (view === 'calendar' && calendarScope === 'saved' && !saved.has(event.id)) return false
    return `${event.title} ${event.description}`.toLowerCase().includes(query.toLowerCase())
  }), [displayEvents, activeCategory, view, calendarScope, saved, query, equipment])
  const categoryEvents = useMemo(() => activeCategory
    ? displayEvents
      .filter(event => categoryForKind(event.kind)?.id === activeCategory.id && `${event.title} ${event.description}`.toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    : [], [displayEvents, activeCategory, query])
  const groups = useMemo(() => {
    const result = new Map<string, SkyEvent[]>()
    for (const event of filtered) {
      const ongoing = new Date(event.startsAt).getTime() <= Date.now() && new Date(event.endsAt).getTime() >= Date.now()
      const label = ongoing ? 'Happening now' : new Date(event.startsAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', timeZone: displayTimeZone })
      result.set(label, [...(result.get(label) ?? []), event])
    }
    return [...result]
  }, [filtered, displayTimeZone])
  const searching = query.trim().length > 0
  const feedDays = useMemo(() => {
    const now = new Date()
    const shower = featuredMeteorShower(now)
    const showerKey = shower ? shower.id.replace(/-\d{4}$/, '').toLowerCase().replace(/[^a-z0-9]/g, '') : ''
    // The active shower has its own featured card in today's section, so hide
    // its calendar copy from the day stream (search still finds every row).
    const source = searching ? filtered : filtered.filter(event => {
      if (!shower || event.kind !== 'meteor_shower') return true
      const key = (event.target ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
      return key !== showerKey && key !== shower.name.toLowerCase().replace(/[^a-z0-9]/g, '')
    })
    return groupFeedEvents(source, displayTimeZone, now)
  }, [filtered, displayTimeZone, searching])
  const feedNow = new Date()
  const todayKey = dateKeyInZone(feedNow, displayTimeZone)
  const todayInfo = feedDayInfo(todayKey, displayTimeZone, feedNow)
  const todayEvents = feedDays.find(day => day.key === todayKey)?.events ?? []
  const futureDays = feedDays.filter(day => day.key !== todayKey)
  const isRelevantEvent = (event: SkyEvent) => {
    const category = categoryForKind(event.kind)?.id
    return preferredValues.includes(event.kind) || preferredValues.includes(event.target) || Boolean(category && preferredValues.includes(category))
  }
  const feedCard = (event: SkyEvent) => <FeedNewsCard
    key={event.id}
    event={event}
    timeZone={displayTimeZone}
    saved={saved.has(event.id)}
    pending={pending === event.id}
    relevant={isRelevantEvent(event)}
    onOpen={() => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); setDetail(event) }}
    onToggleSave={() => void toggleSave(event)}
  />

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

  async function refreshJournal() {
    const notes = await db.observations.where('userId').equals(scopeId).reverse().sortBy('observedAt')
    setEntries(notes)
  }

  async function copyText(text: string): Promise<boolean> {
    if (!navigator.clipboard?.writeText) return false
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }

  async function shareEntry(entry: ObservationLogEntry) {
    if (!user) {
      setMessage('Sign in to share a public link.')
      openAuth()
      return
    }
    setPending(entry.id)
    try {
      const url = await shareObservation(entry)
      await refreshJournal()
      setMessage(await copyText(url) ? 'Public link copied. Anyone with the link can view this entry.' : `Public link ready: ${url}`)
      trackEvent('Journal entry shared', { entry_id: entry.id, has_photo: Boolean(entry.photo) })
    } catch {
      setMessage('Could not share this entry. Check your connection and try again.')
    } finally { setPending(null) }
  }

  async function unshareEntry(entry: ObservationLogEntry) {
    setPending(entry.id)
    try {
      await unshareObservation(entry)
      await refreshJournal()
      setMessage('This entry is private again.')
      trackEvent('Journal entry made private', { entry_id: entry.id })
    } catch {
      setMessage('Could not make this entry private. Try again.')
    } finally { setPending(null) }
  }

  async function copyShareLink(entry: ObservationLogEntry) {
    if (!entry.remoteId) return
    const url = shareUrlForRemoteId(entry.remoteId)
    setMessage(await copyText(url) ? 'Public link copied.' : `Public link: ${url}`)
  }

  const title = view === 'showers' ? 'Meteor showers' : view === 'dictionary' ? 'Sky Dictionary' : view === 'collections' ? 'Collections' : view === 'calendar' ? 'Calendar' : view === 'journal' ? 'Journal' : view === 'account' ? 'Settings' : view === 'skills' ? 'Skills tree' : view === 'inspect' ? 'Component workbench' : activeCategory?.label ?? 'Feed'
  const showDocumentSearch = ['feed', 'collections', 'calendar', 'journal'].includes(view)

  return <div className={`atlas-workspace${collapsed ? ' rail-collapsed' : ''}`}>
    <div className="workspace-stars"><Starfield palette="paper" motion="static" density={220} /></div>
    <nav className="workspace-rail" aria-label="Primary">
      <NavLink to="/app/hub" className="workspace-mark" aria-label="Atlas home"><img src="/atlas-icon.png" alt="" className="brand-mark" />Atlas</NavLink>
      <button type="button" className="rail-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => { trackEvent('Sidebar toggled', { collapsed: !collapsed }); setCollapsed(!collapsed); localStorage.setItem('atlas-sidebar-collapsed', collapsed ? '0' : '1'); setWorkspaceValue(scopeId, 'preference:sidebar', !collapsed) }}>{collapsed ? '›' : '‹'}<span className="rail-label">Collapse</span></button>
      <div className="rail-pages">{NAV.map(item => <NavLink key={item.to} to={item.to} title={item.name} aria-label={item.name} className={({ isActive }) => `rail-button rail-${item.icon}${isActive ? ' active' : ''}`}><Icon name={item.icon} /><span className="rail-label">{item.name}</span></NavLink>)}</div>

    </nav>
    <main className={`workspace-document ${view === 'collections' ? 'workspace-document-wide' : ''}`}>
      <nav className="workspace-mobile-nav" aria-label={compactHeader ? 'Primary mobile' : 'Page tools'}>
        <NavLink to="/app/hub" className="mobile-workspace-mark" aria-label="Atlas home" onClick={() => closeMobileMenu(false)}><img src="/atlas-icon.png" alt="" className="brand-mark" /><span className="mobile-workspace-name">Atlas</span></NavLink>
        <div className="document-tools">
          <button type="button" className={hasLocation ? '' : 'location-unset'} onClick={() => setLocationOpen(true)}><span className="location-label">{hasLocation ? city.name : 'Set location'}</span><span className="tool-caret" aria-hidden="true">⌄</span></button>
          {showDocumentSearch && <label className="document-search"><Icon name="search" /><input ref={searchRef} type="search" aria-label="Search" placeholder="Search" value={query} onChange={event => setQuery(event.target.value)} /></label>}
        </div>
        <button ref={mobileMenuButtonRef} type="button" className="mobile-menu-toggle" aria-haspopup="dialog" aria-expanded={mobileMenuOpen} aria-controls="mobile-primary-links" onClick={() => setMobileMenuOpen(open => !open)}>Menu</button>
        {mobileMenuOpen && <div className="mobile-menu-backdrop" aria-hidden="true" onClick={() => closeMobileMenu()} />}
        <div ref={mobileMenuPanelRef} id="mobile-primary-links" className="mobile-primary-links" role="dialog" aria-modal="true" aria-label="Primary navigation" hidden={!mobileMenuOpen}>
          <span className="mobile-menu-handle" aria-hidden="true" />
          <div className="mobile-menu-head">
            <div>
              <span className="data-label">Atlas</span>
              <h2 className="mobile-menu-title">Menu</h2>
            </div>
            <button type="button" className="mobile-menu-close" aria-label="Close menu" onClick={() => closeMobileMenu()}>×</button>
          </div>
          <div className="mobile-menu-grid">
            {NAV.map(item => <NavLink key={item.to} to={item.to} className={({ isActive }) => `mobile-rail-button rail-${item.icon}${isActive ? ' active' : ''}`} onClick={() => closeMobileMenu()}><Icon name={item.icon} /><span>{item.name}</span></NavLink>)}
          </div>
        </div>
      </nav>
      <header className="document-heading"><h1>{title}</h1>{view === 'journal' && <div className="journal-actions"><button type="button" className="quiet-button" onClick={() => setJournalEditor({ entry: null })}>Add entry</button><button type="button" className="quiet-button" aria-label="Check in to a past night" onClick={() => setPastCheckInOpen(true)}><span className="journal-action-long">Check in to a past night</span><span className="journal-action-short" aria-hidden="true">Past night</span></button></div>}</header>
      {view === 'dictionary' && <label className="dictionary-search">
        <Icon name="search" /><input ref={searchRef} type="search" aria-label="Search the Sky Dictionary" placeholder="Search objects or constellations" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      {message && <p className="workspace-message" role="status">{message}</p>}
      <Suspense fallback={<p className="empty-state" role="status">Loading…</p>}>
      {view === 'showers' ? <MeteorShowers place={city} selectedId={pathname.split('/')[3]} onChooseLocation={() => setLocationOpen(true)} /> : view === 'dictionary' ? <ObjectDictionary city={city} query={query} saved={targetIds} onOpen={setObjectDetail} onChooseLocation={() => setLocationOpen(true)} /> : view === 'inspect' ? <ComponentWorkbench city={city} /> : view === 'skills' ? <SkillsTree entries={entries} userId={scopeId} /> : view === 'collections' ? <div className="collection-grid">{EVENT_CATEGORIES.filter(item => item.id !== 'guides' && item.label.toLowerCase().includes(query.toLowerCase())).map(item => {
        const count = displayEvents.filter(event => item.kinds.includes(event.kind)).length
        return <button type="button" className="collection-tile" key={item.id} onClick={() => navigate(`/app/hub?category=${item.id}`)}><strong>{item.label}</strong><footer><span className="tile-mark" aria-hidden="true">✦</span><span>{count} {count === 1 ? 'event' : 'events'}</span></footer></button>
      })}</div> : view === 'account' ? <section className="account-content"><h2>{user ? user.email : 'A space for your sky'}</h2><p>{user ? 'Your calendar and journal are connected to your account.' : 'Explore the sky and keep notes on this device. Sign in to keep your observations across devices.'}</p><button type="button" className="quiet-button" onPointerEnter={user ? undefined : prewarmAuthExperience} onFocus={user ? undefined : prewarmAuthExperience} onClick={() => user ? signOut() : openAuth()}>{user ? 'Sign out' : 'Sign in / create account'}</button><section><h2>Sky Pass</h2>{user?.entitled ? <p>Sky Pass is active on your account.</p> : <><p>{SKY_PASS_SUMMARY}</p><button type="button" className="quiet-button" disabled={checkoutLoading} onPointerEnter={user ? undefined : prewarmAuthExperience} onFocus={user ? undefined : prewarmAuthExperience} onClick={() => void upgrade()}>{checkoutLoading ? 'Opening checkout…' : user ? 'Upgrade to Sky Pass' : 'Sign in to upgrade'}</button>{checkoutError && <p role="alert">{checkoutError}</p>}</>}</section><section><h2>Sync</h2><p>{!user ? 'Sign in to sync your journal, lessons and preferences across devices.' : syncPending ? `${syncPending} workspace changes waiting to sync.` : 'Workspace changes saved. Journal retries run on reconnect.'}</p></section><section><h2>Location</h2><p>{hasLocation ? city.name : 'Not set yet'}</p><button type="button" className="text-button" onClick={() => setLocationOpen(true)}>{hasLocation ? 'Change location' : 'Choose location'}</button></section></section> : view === 'journal' ? <JournalView entries={entries} query={query} pendingId={pending} onEdit={entry => setJournalEditor({ entry })} onShare={entry => void shareEntry(entry)} onUnshare={entry => void unshareEntry(entry)} onCopyLink={entry => void copyShareLink(entry)} onOpenEvent={event => setDetail(event)} /> : <>
        {view === 'feed' ? <>
          {activeCategory ? <section className="category-results" aria-label={`${activeCategory.label} events`}>
            <div className="category-results-head">
              <p className="document-intro">{hasLocation ? `Events in ${activeCategory.label} visible from ${city.name} in the next ${days} days.` : `Events in ${activeCategory.label} that apply everywhere, in the next ${days} days.`}</p>
              <button type="button" className="text-button" onClick={() => navigate('/app/events')}>All collections</button>
            </div>
            {loading ? <p className="empty-state" role="status">Loading events…</p> : categoryEvents.length === 0 ? <div className="empty-state category-empty">
              <p>{query.trim() ? `No ${activeCategory.label.toLowerCase()} events match “${query.trim()}”.` : hasLocation ? `No ${activeCategory.label.toLowerCase()} events are scheduled in the next ${days} days for ${city.name}.` : `No global ${activeCategory.label.toLowerCase()} events are scheduled in the next ${days} days.`}</p>
              {!hasLocation && <button type="button" className="quiet-button" onClick={() => setLocationOpen(true)}>Choose a location</button>}
            </div> : <div className="feed-more-results">
              {categoryEvents.map(event => <CategoryEventCard key={event.id} event={event} timeZone={displayTimeZone} saved={saved.has(event.id)} pending={pending === event.id} onOpen={() => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); setDetail(event) }} onToggleSave={() => void toggleSave(event)} />)}
            </div>}
          </section> : <>
          {!hasLocation && <section className="location-cta" aria-label="Set your location">
            <span className="data-label">Start here</span>
            <h2>See tonight’s sky where you are</h2>
            <p>Atlas needs your location to calculate visible targets, dark hours and weather. It does not guess a city. Until then, explore flagship events worldwide and the rest of Atlas below.</p>
            <button type="button" className="quiet-button" onClick={() => setLocationOpen(true)}>Choose a location</button>
          </section>}
          {!hasLocation && targetIds.length > 0 && <SavedDictionaryTargets ids={targetIds} city={city} onOpen={setObjectDetail} />}
          {!hasLocation && <Suspense fallback={<p className="empty-state" role="status">Loading worldwide events…</p>}><WorldwideFeed city={city} flagships={worldwide.flagships} other={worldwide.other} ready={worldwideSources !== null} query={query} saved={saved} pending={pending} entitled={Boolean(user?.entitled)} onOpen={event => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); setDetail(event) }} onToggleSave={event => void toggleSave(event)} onOpenShower={id => navigate(`/app/showers/${id}`)} onChooseLocation={() => setLocationOpen(true)} /></Suspense>}
          {hasLocation && <div className="feed-newsletter">
            <div className="equipment-filter" role="group" aria-label="Your gear">{GEAR_OPTIONS.map(({ value, label }) => <button type="button" key={value} aria-pressed={equipment === value} onClick={() => chooseGear(value)}>{label}</button>)}</div>
            {searching ? <>
              {loading && <p className="empty-state" role="status">Loading your sky…</p>}
              {!loading && feedDays.length === 0 && <div className="empty-state"><p>No events match “{query.trim()}”. Try another word or gear.</p><button type="button" className="quiet-button" onClick={() => { setQuery(''); searchRef.current?.focus() }}>Clear search</button></div>}
              {feedDays.map(day => <section className="feed-day" key={day.key} aria-label={day.label}>
                <FeedDayHeader info={day} timeZone={displayTimeZone} />
                <div className="feed-day-cards">{day.events.map(event => feedCard(event))}</div>
              </section>)}
            </> : <>
              <section className="feed-day feed-day-today" aria-label="Today">
                <FeedDayHeader info={todayInfo} timeZone={displayTimeZone} headingLevel={2} />
                <div className="feed-day-cards">
                  <DailyFocus city={city} equipment={equipment} onRecommendation={setFeaturedTarget} onOpenTarget={setDetail} onShowMore={revealMoreTonight} />
                  {todayEvents.map(event => feedCard(event))}
                </div>
              </section>
              {futureDays.map(day => <section className="feed-day" key={day.key} aria-label={day.label}>
                <FeedDayHeader info={day} timeZone={displayTimeZone} />
                <div className="feed-day-cards">{day.events.map(event => feedCard(event))}</div>
              </section>)}
              <div className="feed-day-cards feed-day-extras">
                <MeteorShowerFeedCard place={city} onOpen={id => navigate(`/app/showers/${id}`)} />
                {targetIds.length > 0 && <SavedDictionaryTargets ids={targetIds} city={city} onOpen={setObjectDetail} />}
                <FeedBriefing city={city} equipment={equipment} catalogueKey={events.map(event => `${event.id}:${event.updatedAt}`).join('|')} />
              </div>
              {loading && <p className="empty-state" role="status">Loading your sky…</p>}
              <details ref={feedMoreRef} className="feed-more" id="feed-more" open={feedMoreOpen} onToggle={event => setFeedMoreOpen(event.currentTarget.open)}>
                <summary>More targets and events <span>{loading ? 'Loading…' : 'Explore the rest of tonight’s sky'}</span></summary>
                {feedMoreOpen && <Suspense fallback={<p className="empty-state" role="status">Loading more targets…</p>}>
                  {targetIds.length > 0 && <SavedDictionaryTargets ids={targetIds} city={city} onOpen={setObjectDetail} extended />}
                  <FeedMoreTonight city={city} equipment={equipment} featuredTarget={featuredTarget} preferredValues={preferredValues} query={query} saved={saved} pending={pending} onOpen={event => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); setDetail(event) }} onToggleSave={event => void toggleSave(event)} />
                  <SkyNavigationGuide />
                  <TripSuggestions city={city} entitled={Boolean(user?.entitled)} onUpgrade={() => void upgrade()} />
                </Suspense>}
              </details>
              <p className="feed-photo-credits">Photography from Wikimedia Commons and NASA. <a href="/feed/CREDITS.md" target="_blank" rel="noreferrer">Photo credits and licenses</a></p>
            </>}
          </div>}
          </>}
        </> : <>
        <div className="equipment-filter" role="group" aria-label="Viewing equipment">{GEAR_OPTIONS.map(({ value, label }) => <button type="button" key={value} aria-pressed={equipment === value} onClick={() => chooseGear(value)}>{label}</button>)}</div>
        <h2 className="upcoming-heading">{view === 'calendar' ? (calendarScope === 'saved' ? 'Saved nights' : 'All events') : 'Coming up'}</h2>
        <div className="document-filter">{view === 'calendar' ? <><button type="button" aria-pressed={calendarScope === 'saved'} onClick={() => setCalendarScope('saved')}>Saved events</button><button type="button" aria-pressed={calendarScope === 'all'} onClick={() => setCalendarScope('all')}>All events</button></> : <button type="button" onClick={() => navigate('/app/events')}>{category ? 'All collections' : 'Collections'} <span aria-hidden="true">⌄</span></button>}</div>
        {!hasLocation && <p className="data-note">Times show in UTC until you choose a location.</p>}
        {loading && <p className="empty-state" role="status">Loading your sky…</p>}
        {!loading && groups.length === 0 && <div className="empty-state"><p>{query ? 'No events match your search.' : view === 'calendar' && calendarScope === 'saved' ? 'Nothing saved yet. Add an event from your feed.' : 'No scheduled events in this window. Try another location or check back later.'}</p>{query ? <button type="button" className="quiet-button" onClick={() => { setQuery(''); searchRef.current?.focus() }}>Clear search</button> : view === 'calendar' && calendarScope === 'saved' ? <button type="button" className="quiet-button" onClick={() => navigate('/app/hub')}>Browse the feed</button> : null}</div>}
        {groups.map(([label, rows]) => <section className="event-section" key={label}><h2>{label}</h2>{rows.map(event => <article className="feed-entry" key={event.id}><p className="feed-entry-category">{categoryForKind(event.kind)?.label}</p><button type="button" className="event-open" onClick={() => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); const newsletterSignal = newsletterSignalProperties(event.kind, 'opened', 'event-feed'); if (newsletterSignal) trackEvent('Newsletter content signal', newsletterSignal); setDetail(event) }}>{event.title}</button><FeedCover image={eventFeedImage(event)} className="feed-event-cover" /><div className="event-data"><time dateTime={event.startsAt}>{new Date(event.startsAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: displayTimeZone })}{displayTimeZone === 'UTC' ? ' UTC' : ''}</time>{new Date(event.startsAt).getTime() <= Date.now() && new Date(event.endsAt).getTime() >= Date.now() && <span>Started {new Date(event.startsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: displayTimeZone })}</span>}{event.endsAt && new Date(event.endsAt).getTime() > new Date(event.startsAt).getTime() && <span>Until {new Date(event.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: displayTimeZone })}</span>}</div><footer><button type="button" className="text-button" onClick={() => { trackEvent('Event details opened', { event_id: event.id, kind: event.kind }); const newsletterSignal = newsletterSignalProperties(event.kind, 'opened', 'event-feed'); if (newsletterSignal) trackEvent('Newsletter content signal', newsletterSignal); setDetail(event) }}>Viewing details</button><button type="button" className="quiet-button" aria-label={`${saved.has(event.id) ? 'Remove' : 'Add'} ${event.title} ${saved.has(event.id) ? 'from' : 'to'} calendar`} disabled={pending !== null} onClick={() => void toggleSave(event)}>{pending === event.id ? 'Saving…' : saved.has(event.id) ? 'Remove from calendar' : 'Add to calendar'}</button></footer></article>)}</section>)}
        </>}
      </>}
      </Suspense>
    </main>
    {locationOpen && <Sheet title="Your location" close={() => setLocationOpen(false)}><Suspense fallback={<p className="sheet-loading" role="status">Loading location search…</p>}><LocationPicker onSelect={place => { setManualLocation(place); setWorkspaceValue(scopeId, 'preference:location', place); setLocationOpen(false) }} /></Suspense></Sheet>}
    {objectDetail && <Sheet title={objectDetail.name} close={() => setObjectDetail(null)}><Suspense fallback={<p className="sheet-loading" role="status">Loading target…</p>}><DictionaryTargetDetails target={objectDetail} city={city} saved={targetIds.includes(objectDetail.id)} onToggle={() => toggleDictionaryTarget(objectDetail.id)} onChooseLocation={() => { setObjectDetail(null); setLocationOpen(true) }} /></Suspense>{message && <p role="alert">{message}</p>}</Sheet>}
    {detail && <Sheet title={detail.title} close={() => setDetail(null)}><p className="detail-date">{new Date(detail.startsAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short', timeZone: displayTimeZone })}{displayTimeZone === 'UTC' ? ' UTC' : ''}</p><EventDetailCover event={detail} /><p className="detail-description">{formatEventCopy(detail.content || detail.description || 'Viewing details will appear here as they become available.', displayTimeZone)}</p><EventGuide event={detail} location={hasLocation ? { lat: city.lat, lon: city.lon, name: city.name, timeZone: city.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone } : undefined} />{isGeneratedWorldwideEventId(detail.id) ? <p className="field-note">Worldwide event · UTC. Saving keeps it on this device’s calendar.{!hasLocation && <> <button type="button" className="text-button" onClick={() => { setDetail(null); setLocationOpen(true) }}>Choose a location</button> for local viewing steps.</>}</p> : !hasLocation && <p className="field-note">Set a location to see local viewing steps for this event. <button type="button" className="text-button" onClick={() => { setDetail(null); setLocationOpen(true) }}>Choose a location</button></p>}<button type="button" className="quiet-button" disabled={pending !== null} onClick={() => void toggleSave(detail)}>{pending === detail.id ? 'Saving…' : saved.has(detail.id) ? 'Remove from calendar' : 'Add to calendar'}</button></Sheet>}
    {journalEditor && <Sheet title={journalEditor.entry ? 'Edit journal entry' : 'New journal entry'} close={() => setJournalEditor(null)}><JournalEntrySheet existing={journalEditor.entry} userId={scopeId} defaultLocationLabel={hasLocation ? city.name : ''} onCancel={() => setJournalEditor(null)} onSaved={() => { setJournalEditor(null); setMessage('Journal entry saved.'); void refreshJournal() }} /></Sheet>}
    {pastCheckInOpen && <Suspense fallback={<SheetLoading label="Loading past-night check-in…" />}><PastCheckInSheet open={pastCheckInOpen} onClose={() => setPastCheckInOpen(false)} currentLocation={city} onUpgradeClick={() => { setPastCheckInOpen(false); navigate('/app/settings') }} onSaved={() => void refreshJournal()} /></Suspense>}
    {authOpen && <Sheet title="Your Atlas account" close={() => setAuthOpen(false)}><Suspense fallback={<p className="sheet-loading" role="status">Loading secure sign-in…</p>}><AuthForm source="workspace" onSignedIn={() => setAuthOpen(false)} onSignedUp={() => setAuthOpen(false)} /></Suspense></Sheet>}
  </div>
}

export default function App() {
  return <ToastProvider><Routes><Route path="/app/*" element={<Workspace />} /><Route path="/tonight" element={<Navigate to="/app/hub" replace />} /><Route path="*" element={<Navigate to="/app/hub" replace />} /></Routes></ToastProvider>
}
