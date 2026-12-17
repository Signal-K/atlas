import { useEffect, useMemo, useRef, useState, lazy, Suspense, type ReactNode, type FormEvent } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Starfield } from './components/mobile/Starfield'
import { MobileIcon } from './components/mobile/MobileIcon'
import { useToast } from './components/mobile/Toast'
import { HomeTonight } from './components/HomeTonight'
import { ObservingHabit } from './components/ObservingHabit'
import { QuickLogSheet, type QuickLogInput } from './components/QuickLogSheet'
import { NightPlanSheet } from './components/NightPlanSheet'
import { MeteorShowers } from './components/MeteorShowers'
import { useAppLocation } from './providers/useAppLocation'
import { useEntitlementSync } from './providers/useEntitlementSync'
import { useAuth, signOut } from './lib/auth'
import { type City } from './lib/cities'
import { db, type ObservationLogEntry, type SkyEvent, type StreakState } from './lib/db'
import { getEventsInRange, pullSkyEvents, pullObservations, pushObservation } from './lib/sync'
import { getTaggedEventIds, pullTaggedEvents, toggleEventTag } from './lib/eventTags'
import { categoryForKind, EVENT_CATEGORIES, GUIDE_KIND_IDS } from './lib/eventCategories'
import { isVisibleLocalEvent } from './lib/eventFilters'
import { eventLookaheadDays } from './lib/entitlementLimits'
import { pb } from './lib/pocketbase'
import { enqueueObservationRetry, flushSyncQueue } from './lib/syncQueue'
import { workspaceValue, setWorkspaceValue, syncWorkspaceState, workspacePending } from './lib/workspaceSync'
import { trackEvent } from './lib/analytics'
import { newsletterSignalProperties } from './lib/newsletterSignals'
import { startPolarCheckout } from './lib/entitlement'
import { SKY_PASS_SUMMARY } from './lib/pricing'
import { PastCheckInSheet } from './components/mobile/PastCheckInSheet'
import { ToastProvider } from './components/mobile/Toast'
import { useEntryPhotoUrl } from './lib/useEntryPhotoUrl'
import { getPreferredEventTypes } from './lib/eventPreferences'
import { storeGear } from './lib/deepSkyTonight'
import { EQUIPMENT_OPTIONS, matchesEquipment, type Equipment } from './lib/feedEquipment'
import type { DictionaryTarget } from './lib/objectDictionary'
import { changeSyncedTarget, isTargetSyncStorageChange, readSavedTargets, readSyncedTargetIDs, syncSavedTargets, toggleSavedTarget } from './lib/dictionarySavedTargets'
import { dictionaryTargetTransport } from './lib/dictionaryTargetTransport'
import { recordWeeklyActivity } from './lib/streaks'
import { useTonightPlan } from './lib/useTonightPlan'
import { mergePlanEvents } from './lib/tonightEvents'
import { summarizeObservingHabit } from './lib/observingHabit'

const ComponentWorkbench = lazy(() => import('./components/ComponentWorkbench').then(module => ({ default: module.ComponentWorkbench })))
const SkillsTree = lazy(() => import('./components/SkillsTree').then(module => ({ default: module.SkillsTree })))
const LocationPicker = lazy(() => import('./components/LocationPicker').then(module => ({ default: module.LocationPicker })))
const AuthForm = lazy(() => import('./components/AuthForm').then(module => ({ default: module.AuthForm })))
const ObjectDictionary = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.ObjectDictionary })))
const DictionaryTargetDetails = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.DictionaryTargetDetails })))
const SavedDictionaryTargets = lazy(() => import('./components/ObjectDictionary').then(module => ({ default: module.SavedDictionaryTargets })))

type IconName = 'tonight' | 'plan' | 'journal' | 'sky' | 'shower' | 'progress' | 'settings' | 'search' | 'person'
const paths: Record<IconName, string> = {
  tonight: 'M12 3l2.2 5.6L20 10l-5.8 1.4L12 17l-2.2-5.6L4 10l5.8-1.4L12 3z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z',
  plan: 'M4 6h16v14H4z M8 3v6 M16 3v6 M4 11h16 M8 15h3 M8 18h6',
  journal: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z M5 17a3 3 0 0 1 3-3h11 M9 8h6 M9 11h4',
  sky: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5z M8 7h8 M8 10.5h5',
  shower: 'M5 4l2 5 M11 3l2 5 M17 4l2 5 M7 13l2 5 M13 12l2 5 M19 13l2 5',
  progress: 'M5 20V10 M12 20V4 M19 20v-7',
  settings: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4',
  search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  person: 'M20 21a8 8 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
}

function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

const NAV_GROUPS: { label: string; items: { to: string; name: string; icon: IconName }[] }[] = [
  {
    label: 'Observe',
    items: [
      { to: '/app/hub', name: 'Tonight', icon: 'tonight' },
      { to: '/app/calendar', name: 'Plan', icon: 'plan' },
      { to: '/app/journal', name: 'Journal', icon: 'journal' },
    ],
  },
  {
    label: 'Explore',
    items: [
      { to: '/app/dictionary', name: 'Sky Dictionary', icon: 'sky' },
      { to: '/app/showers', name: 'Meteor showers', icon: 'shower' },
      { to: '/app/skills', name: 'Progress', icon: 'progress' },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/app/settings', name: 'Settings', icon: 'settings' }],
  },
]

const MOBILE_NAV: { to: string; name: string; icon: IconName }[] = [
  { to: '/app/hub', name: 'Tonight', icon: 'tonight' },
  { to: '/app/calendar', name: 'Plan', icon: 'plan' },
  { to: '/app/journal', name: 'Journal', icon: 'journal' },
  { to: '/app/dictionary', name: 'Sky', icon: 'sky' },
  { to: '/app/settings', name: 'You', icon: 'person' },
]

const RATING_LABELS: Record<string, string> = {
  great: 'Great night',
  good: 'Good night',
  ok: 'Quick look',
  poor: 'Clouded out',
}

function isGeneratedTarget(event: SkyEvent): boolean {
  return /^(bright-star|binocular-target|telescope-target)-/.test(event.id)
}

function JournalEntryCard({ entry }: { entry: ObservationLogEntry }) {
  const photoUrl = useEntryPhotoUrl(entry.photo)
  return (
    <article className="journal-entry">
      <header className="journal-entry-head">
        <time dateTime={entry.observedAt}>
          {new Date(entry.observedAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
        </time>
        <div className="journal-entry-badges">
          {entry.attemptRating && <span className={`rating-pill rating-${entry.attemptRating}`}>{RATING_LABELS[entry.attemptRating]}</span>}
          {entry.checkInKind === 'past' && <small className="journal-entry-kind">Past night</small>}
        </div>
      </header>
      <h2>{entry.targetName || 'An observing night'}</h2>
      {photoUrl && <img className="journal-entry-photo" src={photoUrl} alt="Photo attached to this journal entry" loading="lazy" />}
      {entry.note && <p>{entry.note}</p>}
      <footer className="journal-entry-foot">
        <span>{entry.locationLabel}</span>
        {entry.eventId && <span>Linked sky event</span>}
        {entry.reviewStatus === 'unsent' && <small className="journal-review-status">Waiting to send for review</small>}
        {entry.reviewStatus === 'pending' && <small className="journal-review-status">Awaiting review</small>}
      </footer>
    </article>
  )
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
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
      <header><h2>{title}</h2><button type="button" onClick={close} aria-label="Close">×</button></header>
      {children}
    </dialog>
  )
}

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
  const toast = useToast()
  const { user } = useAuth()
  const { currentLocation: city, setManualLocation } = useAppLocation()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('atlas-sidebar-collapsed') === '1')
  const [equipment, setEquipment] = useState<Equipment>(savedFeedGear)
  const [events, setEvents] = useState<SkyEvent[]>([])
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [entries, setEntries] = useState<ObservationLogEntry[]>([])
  const [streak, setStreak] = useState<StreakState | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [locationOpen, setLocationOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)
  const [pastCheckInOpen, setPastCheckInOpen] = useState(false)
  const [detail, setDetail] = useState<SkyEvent | null>(null)
  const [calendarScope, setCalendarScope] = useState<'saved' | 'all'>('saved')
  const [planOpen, setPlanOpen] = useState(false)
  const [quickLogOpen, setQuickLogOpen] = useState(false)
  const [quickLogTarget, setQuickLogTarget] = useState<string | null>(null)
  const [justLogged, setJustLogged] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const feedMoreRef = useRef<HTMLDetailsElement>(null)
  const [feedMoreOpen, setFeedMoreOpen] = useState(false)
  const [featuredTarget, setFeaturedTarget] = useState<SkyEvent | null>(null)
  const [preferredValues, setPreferredValues] = useState<string[]>([])
  const [objectDetail, setObjectDetail] = useState<DictionaryTarget | null>(null)
  const days = eventLookaheadDays(Boolean(user?.entitled))
  const scopeId = user?.id ?? 'local'
  const readTargetScope = (scope: string) => scope === 'local' ? readSavedTargets(scope) : readSyncedTargetIDs(scope)
  const [savedTargets, setSavedTargets] = useState(() => ({ scope: scopeId, ids: readTargetScope(scopeId) }))
  const targetIds = savedTargets.scope === scopeId ? savedTargets.ids : readTargetScope(scopeId)
  const syncTargets = useRef<() => void>(() => {})
  const appliedLocation = useRef('')
  const [syncPending, setSyncPending] = useState(0)

  const catalogueKey = useMemo(() => events.map(event => `${event.id}:${event.updatedAt}`).join('|'), [events])
  const tonight = useTonightPlan(city, catalogueKey)
  const planEvents = useMemo(() => mergePlanEvents(events, tonight.plan), [events, tonight.plan])
  const habit = useMemo(() => summarizeObservingHabit(entries, streak), [entries, streak])
  const recentEntry = entries[0] ?? null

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
      if (place && Number.isFinite(place.lat) && Number.isFinite(place.lon) && appliedLocation.current !== key) {
        appliedLocation.current = key
        setManualLocation(place)
      }
    }
    refresh()
    const sync = () => { void syncWorkspaceState(scopeId); void flushSyncQueue() }
    sync()
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      if (workspacePending(scopeId) > 0) void syncWorkspaceState(scopeId)
      void db.syncQueue.count().then(count => { if (count > 0) void flushSyncQueue() })
    }, 30000)
    window.addEventListener('atlas:workspace-state', refresh)
    window.addEventListener('online', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('atlas:workspace-state', refresh)
      window.removeEventListener('online', sync)
      window.removeEventListener('focus', sync)
    }
  }, [scopeId, setManualLocation])

  const category = new URLSearchParams(search).get('category')
  const view = pathname.startsWith('/app/showers') ? 'showers'
    : pathname === '/app/dictionary' ? 'dictionary'
      : pathname === '/app/events' ? 'collections'
        : pathname === '/app/calendar' ? 'calendar'
          : pathname === '/app/journal' || pathname === '/app/history' ? 'journal'
            : pathname === '/app/profile' || pathname === '/app/settings' ? 'account'
              : pathname === '/app/skills' ? 'skills'
                : pathname === '/app/inspect' && import.meta.env.DEV ? 'inspect'
                  : 'feed'

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        await Promise.allSettled([pullSkyEvents(), pullObservations(), pullTaggedEvents()])
        const now = new Date()
        const [rows, ids, notes, storedStreak] = await Promise.all([
          getEventsInRange(now, new Date(now.getTime() + days * 86400000)),
          getTaggedEventIds(),
          db.observations.where('userId').equals(scopeId).reverse().sortBy('observedAt'),
          db.streaks.get(scopeId),
        ])
        if (!active) return
        setEvents(rows.filter(event => !GUIDE_KIND_IDS.has(event.kind) && isVisibleLocalEvent(event, city.lat, city.lon)))
        setSaved(ids)
        setEntries(notes)
        setStreak(storedStreak)
      } catch {
        if (active) setMessage('Could not refresh your sky. Your saved data stays on this device. Try reloading.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [city.lat, city.lon, days, scopeId])

  const routeKey = `${pathname}${search}:${view}`
  const lastRouteKey = useRef(routeKey)
  useEffect(() => {
    trackEvent('Workspace viewed', { view })
    setQuery('')
    setMessage('')
    setJustLogged(false)
    if (lastRouteKey.current === routeKey) return
    lastRouteKey.current = routeKey
    setFeedMoreOpen(false)
    window.scrollTo(0, 0)
  }, [routeKey, view])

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

  const filtered = useMemo(() => {
    const source = view === 'calendar' && calendarScope === 'saved' ? planEvents : events
    return source.filter(event => {
      if (!matchesEquipment(event.kind, equipment)) return false
      if (category && categoryForKind(event.kind)?.id !== category) return false
      if (view === 'calendar' && calendarScope === 'saved' && !saved.has(event.id)) return false
      return `${event.title} ${event.description}`.toLowerCase().includes(query.toLowerCase())
    })
  }, [events, planEvents, category, view, calendarScope, saved, query, equipment])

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
      setMessage('Could not update your plan. Please try again.')
    } finally {
      setPending(null)
    }
  }

  async function refreshJournal() {
    const notes = await db.observations.where('userId').equals(scopeId).reverse().sortBy('observedAt')
    setEntries(notes)
    setStreak(await db.streaks.get(scopeId))
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    const note = String(data.get('note') ?? '').trim()
    if (!title) return
    setPending('journal')
    try {
      const entry: ObservationLogEntry = {
        id: crypto.randomUUID(),
        userId: scopeId,
        observedAt: new Date().toISOString(),
        targetName: title,
        note,
        locationLabel: city.name,
        checkInKind: 'tonight',
      }
      await db.observations.put(entry)
      if (pb.authStore.isValid && !(await pushObservation(entry))) await enqueueObservationRetry(entry.id)
      const nextStreak = await recordWeeklyActivity().catch(() => undefined)
      if (nextStreak) setStreak(nextStreak)
      trackEvent('Journal entry saved', { has_note: Boolean(note), signed_in: Boolean(user) })
      setEntries(current => [entry, ...current])
      setJustLogged(true)
      setComposeOpen(false)
    } catch {
      setMessage('Could not finish saving your note. Please check your journal before trying again.')
    } finally {
      setPending(null)
    }
  }

  async function saveQuickLog(input: QuickLogInput) {
    setPending('quick-log')
    try {
      const entry: ObservationLogEntry = {
        id: crypto.randomUUID(),
        userId: scopeId,
        observedAt: new Date().toISOString(),
        targetName: input.targetName || 'A night outside',
        note: input.note || undefined,
        locationLabel: city.name,
        attemptRating: input.rating,
        checkInKind: 'tonight',
        conditionSummary: tonight.plan?.todayAdvisory
          ? `${Math.round(tonight.plan.todayAdvisory.cloudCoverPct)}% cloud, ${Math.round(tonight.plan.todayAdvisory.precipitationChancePct)}% rain`
          : undefined,
      }
      await db.observations.put(entry)
      if (pb.authStore.isValid && !(await pushObservation(entry))) await enqueueObservationRetry(entry.id)
      const nextStreak = await recordWeeklyActivity().catch(() => undefined)
      if (nextStreak) setStreak(nextStreak)
      trackEvent('Journal entry saved', { has_note: Boolean(entry.note), signed_in: Boolean(user) })
      trackEvent('Observation habit logged', { rating: input.rating, has_target: Boolean(input.targetName), has_note: Boolean(entry.note) })
      setEntries(current => [entry, ...current])
      setJustLogged(true)
      setQuickLogOpen(false)
      toast('Night logged. You showed up.')
    } catch (error) {
      setMessage('Could not finish saving your night. Please try again.')
      throw error
    } finally {
      setPending(null)
    }
  }

  function openQuickLog(prefill?: string) {
    setQuickLogTarget(prefill || featuredTarget?.title || tonight.plan?.targets?.[0]?.title || null)
    setQuickLogOpen(true)
  }

  function openEventDetails(event: SkyEvent) {
    trackEvent('Event details opened', { event_id: event.id, kind: event.kind })
    const newsletterSignal = newsletterSignalProperties(event.kind, 'opened', 'event-feed')
    if (newsletterSignal) trackEvent('Newsletter content signal', newsletterSignal)
    setDetail(event)
  }

  const title = view === 'showers' ? 'Meteor showers'
    : view === 'dictionary' ? 'Sky Dictionary'
      : view === 'collections' ? 'Collections'
        : view === 'calendar' ? 'Your plan'
          : view === 'journal' ? 'Journal'
            : view === 'account' ? 'Settings'
              : view === 'skills' ? 'Progress & skills'
                : view === 'inspect' ? 'Component workbench'
                  : EVENT_CATEGORIES.find(item => item.id === category)?.label ?? 'Tonight'
  const categoryLabel = view === 'feed' && category ? EVENT_CATEGORIES.find(item => item.id === category)?.label : undefined
  const eyebrow = view === 'journal' ? 'Your nights outside'
    : view === 'calendar' ? 'Saved nights and targets'
      : view === 'dictionary' ? 'Find anything in the sky'
        : view === 'showers' ? '2026 guide'
          : view === 'skills' ? 'Learn and progress'
            : view === 'account' ? 'Account and preferences'
              : view === 'collections' ? 'Browse by theme'
                : 'Development'

  const journalEntries = entries.filter(entry => `${entry.targetName} ${entry.note} ${entry.locationLabel}`.toLowerCase().includes(query.toLowerCase()))
  const journalMonths = new Map<string, ObservationLogEntry[]>()
  for (const entry of journalEntries) {
    const month = new Date(entry.observedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    journalMonths.set(month, [...(journalMonths.get(month) ?? []), entry])
  }

  const savedTargetsBlock = targetIds.length > 0 ? (
    <Suspense fallback={null}>
      <SavedDictionaryTargets ids={targetIds} city={city} onOpen={setObjectDetail} />
    </Suspense>
  ) : null

  return (
    <div className={`atlas-workspace${collapsed ? ' rail-collapsed' : ''}`}>
      <div className="workspace-stars"><Starfield dark palette="mono" motion="static" density={110} /></div>

      <nav className="workspace-rail" aria-label="Primary">
        <NavLink to="/app/hub" className="workspace-mark" aria-label="Atlas home">
          <span className="mark-glyph" aria-hidden="true">✦</span>
          <span className="mark-text">Atlas</span>
        </NavLink>
        <button
          type="button"
          className="rail-collapse"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          onClick={() => {
            trackEvent('Sidebar toggled', { collapsed: !collapsed })
            setCollapsed(!collapsed)
            localStorage.setItem('atlas-sidebar-collapsed', collapsed ? '0' : '1')
            setWorkspaceValue(scopeId, 'preference:sidebar', !collapsed)
          }}
        >
          {collapsed ? '›' : '‹'}
          <span className="rail-label">Collapse</span>
        </button>
        <div className="rail-pages">
          {NAV_GROUPS.map(group => (
            <div className="rail-group" key={group.label}>
              <p className="rail-section-label">{group.label}</p>
              {group.items.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.name}
                  aria-label={item.name}
                  className={({ isActive }) => `rail-button rail-${item.icon}${isActive ? ' active' : ''}`}
                >
                  <Icon name={item.icon} />
                  <span className="rail-label">{item.name}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </div>
        <div className="rail-bottom">
          <p className="rail-foot-note">Look up more often.</p>
        </div>
      </nav>

      <Suspense fallback={<p className="empty-state" role="status">Loading…</p>}>
        <main className={`workspace-document view-${view}${view === 'collections' ? ' workspace-document-wide' : ''}`}>
          <div className="document-tools">
            <NavLink to="/app/hub" className="mobile-workspace-mark" aria-label="Atlas home">
              <span className="mark-glyph" aria-hidden="true">✦</span><span className="mark-text">Atlas</span>
            </NavLink>
            <button
              type="button"
              className="location-trigger"
              onClick={() => setLocationOpen(true)}
              aria-label={`Change location. Current location: ${city.name}`}
            >
              <MobileIcon name="pin" size={15} />
              <span className="location-trigger-name">
                {city.name.split(',')[0] || city.name}
                {city.name.includes(',') && <span className="location-trigger-country">{city.name.slice(city.name.indexOf(','))}</span>}
              </span>
              <span aria-hidden="true">⌄</span>
            </button>
            {view !== 'dictionary' && (
              <label className="document-search">
                <Icon name="search" />
                <input
                  ref={searchRef}
                  type="search"
                  aria-label="Search"
                  placeholder="Search"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                />
              </label>
            )}
          </div>

          {view !== 'feed' && (
            <header className={`document-heading${view === 'journal' ? ' document-heading-actions' : ''}`}>
              <div>
                <p className="eyebrow">{eyebrow}</p>
                <h1>{title}</h1>
              </div>
              {view === 'journal' && (
                <div className="journal-actions">
                  <button type="button" className="az-btn az-btn-primary" onClick={() => openQuickLog()}>
                    <MobileIcon name="eye" size={16} /> Log a night
                  </button>
                  <button type="button" className="quiet-button" onClick={() => setComposeOpen(true)}>Add entry</button>
                  <button type="button" className="quiet-button" onClick={() => setPastCheckInOpen(true)}>Check in to a past night</button>
                </div>
              )}
            </header>
          )}

          {view === 'dictionary' && (
            <label className="dictionary-search">
              <Icon name="search" />
              <input
                ref={searchRef}
                type="search"
                aria-label="Search the Sky Dictionary"
                placeholder="Search names, aliases or constellations"
                value={query}
                onChange={event => setQuery(event.target.value)}
              />
            </label>
          )}

          {message && <p className="workspace-message" role="status">{message}</p>}

          {view === 'feed' ? (
            <HomeTonight
              city={city}
              equipment={equipment}
              onChooseGear={chooseGear}
              tonight={tonight}
              featuredTarget={featuredTarget}
              onRecommendation={setFeaturedTarget}
              events={filtered}
              loading={loading}
              saved={saved}
              pending={pending}
              preferredValues={preferredValues}
              query={query}
              savedTargetsBlock={savedTargetsBlock}
              onOpenDetails={openEventDetails}
              onToggleSave={event => void toggleSave(event)}
              feedMoreOpen={feedMoreOpen}
              feedMoreRef={feedMoreRef}
              onFeedMoreToggle={setFeedMoreOpen}
              onRevealMore={revealMoreTonight}
              onOpenPlan={() => setPlanOpen(true)}
              onLogNight={openQuickLog}
              entries={entries}
              streak={streak}
              justLogged={justLogged}
              onOpenShower={id => navigate(`/app/showers/${id}`)}
              onUpgrade={() => void upgrade()}
              entitled={Boolean(user?.entitled)}
              categoryLabel={categoryLabel}
            />
          ) : view === 'showers' ? (
            <MeteorShowers place={city} selectedId={pathname.split('/')[3]} />
          ) : view === 'dictionary' ? (
            <ObjectDictionary city={city} query={query} saved={targetIds} onOpen={setObjectDetail} />
          ) : view === 'inspect' ? (
            <ComponentWorkbench city={city} />
          ) : view === 'skills' ? (
            <SkillsTree entries={entries} userId={scopeId} />
          ) : view === 'collections' ? (
            <div className="collection-grid">
              {EVENT_CATEGORIES.filter(item => item.id !== 'guides' && item.label.toLowerCase().includes(query.toLowerCase())).map(item => {
                const count = events.filter(event => item.kinds.includes(event.kind)).length
                return (
                  <button type="button" className="collection-tile" key={item.id} onClick={() => navigate(`/app/hub?category=${item.id}`)}>
                    <span className="tile-mark" aria-hidden="true">✦</span>
                    <strong>{item.label}</strong>
                    <footer><span>{count} {count === 1 ? 'event' : 'events'}</span><span aria-hidden="true">→</span></footer>
                  </button>
                )
              })}
            </div>
          ) : view === 'account' ? (
            <section className="account-content you-page">
              <div className="you-grid">
                <section className="you-card you-profile-card">
                  <div className="profile-avatar" aria-hidden="true">{user ? user.email.slice(0, 1).toUpperCase() : '✦'}</div>
                  <div className="you-profile-copy">
                    <p className="eyebrow">Atlas account</p>
                    <h2>{user ? user.email : 'A space for your sky'}</h2>
                    <p>{user ? 'Your plan and journal are connected to your account.' : 'Explore the sky and keep notes on this device. Sign in to keep your observations across devices.'}</p>
                  </div>
                  <button type="button" className="az-btn" onClick={() => user ? signOut() : setAuthOpen(true)}>
                    {user ? 'Sign out' : 'Sign in / create account'}
                  </button>
                </section>

                <section className="you-card you-location-card">
                  <span className="you-card-icon" aria-hidden="true"><MobileIcon name="pin" size={20} /></span>
                  <p className="eyebrow">Observing from</p>
                  <h2>{city.name}</h2>
                  <p>Sky positions, dark hours and targets use this place.</p>
                  <button type="button" className="az-btn" onClick={() => setLocationOpen(true)}>Change location</button>
                </section>

                <section className="you-card you-habit-card">
                  <p className="eyebrow">Your observing habit</p>
                  <h2>{habit.headline}</h2>
                  <div className="you-habit-stats">
                    <div><strong>{habit.totalNights}</strong><span>nights logged</span></div>
                    <div><strong>{habit.activeStreakWeeks}</strong><span>week rhythm</span></div>
                    <div><strong>{habit.nightsThisWeek}/{habit.goal}</strong><span>this week</span></div>
                  </div>
                  <p>{habit.progressCopy}</p>
                  <div className="you-card-actions">
                    <button type="button" className="az-btn az-btn-primary" onClick={() => openQuickLog()}>Log a night outside</button>
                    <NavLink className="text-button" to="/app/journal">Open journal</NavLink>
                  </div>
                </section>

                <section className="you-card you-explore-card">
                  <p className="eyebrow">Learn and explore</p>
                  <h2>Go deeper</h2>
                  <div className="you-links">
                    <NavLink to="/app/skills" className="you-link">
                      <span><strong>Progress &amp; skills</strong><small>Lessons and observing milestones</small></span>
                      <span aria-hidden="true">→</span>
                    </NavLink>
                    <NavLink to="/app/showers" className="you-link">
                      <span><strong>Meteor showers</strong><small>Dark windows for 2026 showers</small></span>
                      <span aria-hidden="true">→</span>
                    </NavLink>
                    <NavLink to="/app/dictionary" className="you-link">
                      <span><strong>Sky Dictionary</strong><small>Stars, planets and deep-sky objects</small></span>
                      <span aria-hidden="true">→</span>
                    </NavLink>
                    <NavLink to="/app/events" className="you-link">
                      <span><strong>Collections</strong><small>Browse events by theme</small></span>
                      <span aria-hidden="true">→</span>
                    </NavLink>
                  </div>
                </section>

                <section className="you-card sky-pass-card">
                  <p className="eyebrow">Membership</p>
                  <h2>Sky Pass</h2>
                  {user?.entitled ? (
                    <p>Sky Pass is active on your account.</p>
                  ) : (
                    <>
                      <p>{SKY_PASS_SUMMARY}</p>
                      <button type="button" className="az-btn az-btn-primary" disabled={checkoutLoading} onClick={() => void upgrade()}>
                        {checkoutLoading ? 'Opening checkout…' : user ? 'Upgrade to Sky Pass' : 'Sign in to upgrade'}
                      </button>
                      {checkoutError && <p role="alert">{checkoutError}</p>}
                    </>
                  )}
                </section>

                <section className="you-card you-sync-card">
                  <p className="eyebrow">Sync</p>
                  <h2>Your data</h2>
                  <p>{!user ? 'Sign in to sync your journal, lessons and preferences across devices.' : syncPending ? `${syncPending} workspace changes waiting to sync.` : 'Workspace changes saved. Journal retries run on reconnect.'}</p>
                </section>
              </div>
            </section>
          ) : view === 'journal' ? (
            <section className="journal-page">
              <ObservingHabit entries={entries} streak={streak} onLog={() => openQuickLog()} justLogged={justLogged} />
              <p className="document-intro">Your observing nights, in order. Photos and past-night check-ins stay with each entry.</p>
              {journalEntries.length === 0 ? (
                <div className="journal-empty">
                  <span className="journal-empty-mark" aria-hidden="true">✦</span>
                  <p className="empty-state">{query ? 'No observations match your search.' : 'No entries yet. Start with something you noticed tonight.'}</p>
                  {!query && <button type="button" className="az-btn az-btn-primary" onClick={() => openQuickLog()}>Log tonight’s sky</button>}
                </div>
              ) : (
                [...journalMonths].map(([month, monthEntries]) => (
                  <section className="journal-month" key={month}>
                    <h2>{month}</h2>
                    {monthEntries.map(entry => <JournalEntryCard entry={entry} key={entry.id} />)}
                  </section>
                ))
              )}
            </section>
          ) : (
            <>
              <div className="equipment-filter" role="group" aria-label="Viewing equipment">
                {EQUIPMENT_OPTIONS.map(({ value, label }) => (
                  <button type="button" key={value} aria-pressed={equipment === value} onClick={() => chooseGear(value)}>{label}</button>
                ))}
              </div>
              <h2 className="upcoming-heading">
                {view === 'calendar' ? (calendarScope === 'saved' ? 'Your saved picks' : 'All upcoming nights') : 'Coming up'}
              </h2>
              <div className="document-filter">
                {view === 'calendar' ? (
                  <>
                    <button type="button" aria-pressed={calendarScope === 'saved'} onClick={() => setCalendarScope('saved')}>Saved events</button>
                    <button type="button" aria-pressed={calendarScope === 'all'} onClick={() => setCalendarScope('all')}>All events</button>
                  </>
                ) : (
                  <button type="button" onClick={() => navigate('/app/events')}>{category ? 'All collections' : 'Collections'} <span aria-hidden="true">→</span></button>
                )}
              </div>
              {loading && <p className="empty-state" role="status">Loading your sky…</p>}
              {!loading && groups.length === 0 && (
                <div className="plan-empty">
                  <p className="empty-state">
                    {query ? 'No events match your search.'
                      : view === 'calendar' && calendarScope === 'saved' ? 'Nothing saved yet. Add a target or event from Tonight.'
                        : 'No scheduled events in this window. Try another location or check back later.'}
                  </p>
                  {view === 'calendar' && calendarScope === 'saved' && !query && (
                    <button type="button" className="az-btn az-btn-primary" onClick={() => navigate('/app/hub')}>Explore tonight</button>
                  )}
                </div>
              )}
              {groups.map(([label, rows]) => (
                <section className="event-section" key={label}>
                  <h2>{label}</h2>
                  {rows.map(event => (
                    <article className="feed-entry" key={event.id}>
                      <div className="feed-entry-top">
                        <p className="feed-entry-category">{categoryForKind(event.kind)?.label ?? 'Sky event'}</p>
                        <time dateTime={event.startsAt}>{new Date(event.startsAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone })}</time>
                      </div>
                      <button type="button" className="event-open" onClick={() => openEventDetails(event)}>{event.title}</button>
                      {event.imageUrl && <img className="feed-event-image" src={event.imageUrl} alt="" loading="lazy" onError={imageEvent => { imageEvent.currentTarget.hidden = true }} />}
                      <div className="event-data">
                        {isGeneratedTarget(event) ? (
                          <span>Best around {new Date(event.startsAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: city.timeZone })}</span>
                        ) : (
                          <>
                            {event.target && event.target !== event.id && !/^[a-z0-9]+[_-][a-z0-9_-]+$/i.test(event.target) && <span>{event.target}</span>}
                            {event.endsAt && new Date(event.endsAt) > new Date(event.startsAt) && (
                              <span>Until {new Date(event.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: city.timeZone })}</span>
                            )}
                          </>
                        )}
                      </div>
                      <footer>
                        <button type="button" className="text-button" onClick={() => openEventDetails(event)}>Viewing details</button>
                        <button
                          type="button"
                          className={`quiet-button${saved.has(event.id) ? ' is-saved' : ''}`}
                          aria-label={`${saved.has(event.id) ? 'Remove' : 'Add'} ${event.title} ${saved.has(event.id) ? 'from' : 'to'} calendar`}
                          disabled={pending !== null}
                          onClick={() => void toggleSave(event)}
                        >
                          {pending === event.id ? 'Saving…' : saved.has(event.id) ? 'Remove from calendar' : 'Add to calendar'}
                        </button>
                      </footer>
                    </article>
                  ))}
                </section>
              ))}
            </>
          )}
        </main>
      </Suspense>

      <nav className="workspace-mobile-nav" aria-label="Primary mobile">
        {MOBILE_NAV.map(item => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => `mobile-tab${isActive ? ' active' : ''}`}>
            <Icon name={item.icon} />
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>

      {locationOpen && (
        <Sheet title="Your location" close={() => setLocationOpen(false)}>
          <Suspense fallback={<p role="status">Loading location search…</p>}>
            <LocationPicker onSelect={place => { setManualLocation(place); setWorkspaceValue(scopeId, 'preference:location', place); setLocationOpen(false) }} />
          </Suspense>
        </Sheet>
      )}

      {objectDetail && (
        <Sheet title={objectDetail.name} close={() => setObjectDetail(null)}>
          <Suspense fallback={<p role="status">Loading target…</p>}>
            <DictionaryTargetDetails target={objectDetail} city={city} saved={targetIds.includes(objectDetail.id)} onToggle={() => toggleDictionaryTarget(objectDetail.id)} />
          </Suspense>
          {message && <p role="alert">{message}</p>}
        </Sheet>
      )}

      {detail && (
        <Sheet title={detail.title} close={() => setDetail(null)}>
          <p className="detail-date">{new Date(detail.startsAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short', timeZone: city.timeZone })}</p>
          {detail.imageUrl && <img className="detail-image" src={detail.imageUrl} alt="" />}
          <p className="detail-description">{detail.description || 'Viewing details will appear here as they become available.'}</p>
          <div className="sheet-actions">
            <button type="button" className="az-btn az-btn-primary" onClick={() => { setDetail(null); openQuickLog(detail.title) }}>
              <MobileIcon name="eye" size={16} /> Log this sighting
            </button>
            <button type="button" className="az-btn" disabled={pending !== null} onClick={() => void toggleSave(detail)}>
              {saved.has(detail.id) ? 'Remove from calendar' : 'Add to calendar'}
            </button>
          </div>
        </Sheet>
      )}

      {composeOpen && (
        <Sheet title="New journal entry" close={() => setComposeOpen(false)}>
          <form onSubmit={event => void addNote(event)}>
            <label>What did you observe?<input name="title" required maxLength={200} /></label>
            <label>Notes<textarea name="note" rows={6} maxLength={10000} /></label>
            <button type="submit" className="quiet-button" disabled={pending !== null}>{pending === 'journal' ? 'Saving…' : 'Save entry'}</button>
          </form>
        </Sheet>
      )}

      <PastCheckInSheet
        open={pastCheckInOpen}
        onClose={() => setPastCheckInOpen(false)}
        currentLocation={city}
        onUpgradeClick={() => { setPastCheckInOpen(false); navigate('/app/settings') }}
        onSaved={() => void refreshJournal()}
      />

      {authOpen && (
        <Sheet title="Your Atlas account" close={() => setAuthOpen(false)}>
          <Suspense fallback={<p role="status">Loading sign in…</p>}>
            <AuthForm source="workspace" onSignedIn={() => setAuthOpen(false)} onSignedUp={() => setAuthOpen(false)} />
          </Suspense>
        </Sheet>
      )}

      <NightPlanSheet
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        city={city}
        equipment={equipment}
        plan={tonight.plan}
        loading={tonight.loading}
        events={events}
        saved={saved}
        pending={pending}
        onToggleSave={event => void toggleSave(event)}
        onOpenEvent={openEventDetails}
        onViewPlan={() => navigate('/app/calendar')}
        onLog={targetName => openQuickLog(targetName)}
        onEquipmentChange={chooseGear}
      />

      <QuickLogSheet
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        city={city}
        target={quickLogTarget}
        loggedToday={habit.loggedToday}
        recentEntry={recentEntry}
        onSave={saveQuickLog}
      />
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/app/*" element={<Workspace />} />
        <Route path="/tonight" element={<Navigate to="/app/hub" replace />} />
        <Route path="*" element={<Navigate to="/app/hub" replace />} />
      </Routes>
    </ToastProvider>
  )
}
