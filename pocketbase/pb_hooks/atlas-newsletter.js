// Server-only service. Adapters are injected by tests, never by HTTP clients.
const PREFS = 'atlas_newsletter_preferences'
const EVENTS = 'atlas_newsletter_publications'
const READS = 'atlas_newsletter_reads'
const slugPattern = /^\d{4}-\d{2}-\d{2}$/
const atlasArchive = 'https://youratlas.cc/newsletter/archive-v1.json'
const atlasSegment = '71aa0b67-715a-4829-95c5-425b68864b59'

function pbDate(date = new Date()) { return date.toISOString().replace('T', ' ') }
function first(app, collection, filter, params) { return app.findRecordsByFilter(collection, filter, '', 1, 0, params)[0] }
function verifiedEmail(user) {
  const address = user.getString('email').trim().toLowerCase()
  return user.getBool('verified') && address.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? address : ''
}
function preference(app, userID) { return first(app, PREFS, 'user = {:user}', { user: userID }) }

function snapshot(app, user) {
  const row = preference(app, user.id)
  const inApp = row ? row.getBool('in_app') : false
  const emailChoice = row ? row.getString('email_choice') : ''
  let emailState = row ? row.getString('email_state') : ''
  if (emailChoice && row.getString('email_address') !== verifiedEmail(user)) emailState = 'verification_required'
  const unread = []
  if (inApp) {
    const since = row.getString('in_app_since')
    const events = app.findRecordsByFilter(EVENTS, 'announced_at > {:since}', '-announced_at', 100, 0, { since })
    const reads = new Set(app.findRecordsByFilter(READS, 'user = {:user}', '', 0, 0, { user: user.id }).map(record => record.getString('slug')))
    for (const event of events) {
      const slug = event.getString('slug')
      if (!reads.has(slug)) unread.push({ slug, title: event.getString('title') })
    }
  }
  return {
    revision: row ? row.getInt('revision') : 0, inApp,
    emailChoice: emailChoice || 'unset', emailState: emailState || 'unset',
    verifiedEmail: !!verifiedEmail(user), unread,
  }
}

function savePreferences(app, user, changes) {
  app.runInTransaction(tx => {
    const row = preference(tx, user.id) || new Record(tx.findCollectionByNameOrId(PREFS))
    if (row.getInt('revision') !== changes.revision) throw new BadRequestError('Preferences changed elsewhere. Reload and try again.')
    row.set('user', user.id)
    if (typeof changes.inApp === 'boolean' && changes.inApp !== row.getBool('in_app')) {
      row.set('in_app', changes.inApp)
      row.set('in_app_since', changes.inApp ? pbDate() : '')
    }
    const choice = row.getString('email_choice')
    const state = row.getString('email_state')
    if (changes.retryEmail === true && (changes.email !== undefined || state !== 'error' || !choice)) {
      throw new BadRequestError('Only a failed email change can be retried.')
    }
    if (changes.email !== undefined || changes.retryEmail === true) {
      const wanted = changes.retryEmail === true ? choice : (changes.email ? 'on' : 'off')
      const currentAddress = verifiedEmail(user)
      if (!currentAddress) throw new BadRequestError('Verify your account email before changing delivery.')
      if (changes.retryEmail && row.getString('email_address') !== currentAddress) throw new BadRequestError('Choose email delivery again for this address.')
      // A new verified address requires explicit opt-in. A change of address never inherits consent.
      if (choice !== wanted || changes.retryEmail || row.getString('email_address') !== currentAddress) {
        row.set('email_choice', wanted)
        row.set('email_address', currentAddress)
        row.set('email_state', 'pending')
        row.set('email_job', $security.randomString(20))
      }
    }
    row.set('revision', row.getInt('revision') + 1)
    tx.save(row)
  })
  return snapshot(app, user)
}

function markRead(app, user, slug) {
  if (typeof slug !== 'string' || !slugPattern.test(slug)) throw new BadRequestError('Invalid issue.')
  app.runInTransaction(tx => {
    const prefs = preference(tx, user.id)
    const event = first(tx, EVENTS, 'slug = {:slug}', { slug })
    if (!prefs || !prefs.getBool('in_app') || !event || event.getString('announced_at') <= prefs.getString('in_app_since')) return
    if (first(tx, READS, 'user = {:user} && slug = {:slug}', { user: user.id, slug })) return
    const row = new Record(tx.findCollectionByNameOrId(READS))
    row.set('user', user.id); row.set('slug', slug)
    tx.save(row)
  })
  return snapshot(app, user)
}

function eligiblePublication(archive, slug, today) {
  if (!slugPattern.test(slug) || !archive || archive.version !== 1 || !Array.isArray(archive.issues)) return null
  if (slug <= '2026-12-11' || slug !== today) return null // no historical or advance announcements
  const issue = archive.issues.find(entry => entry && entry.slug === slug && entry.published === slug)
  return issue && typeof issue.title === 'string' && issue.title.length > 0 && issue.title.length <= 160 && issue.sections?.length ? issue : null
}

function announce(app, slug, fetchArchive, now = new Date()) {
  if (typeof slug !== 'string' || !slugPattern.test(slug)) throw new BadRequestError('Invalid issue.')
  const existing = first(app, EVENTS, 'slug = {:slug}', { slug })
  if (existing) return { announced: false, slug }
  const issue = eligiblePublication(fetchArchive(), slug, now.toISOString().slice(0, 10))
  if (!issue) throw new BadRequestError('Only today’s published Atlas issue can be announced.')
  let announced = false
  app.runInTransaction(tx => {
    if (first(tx, EVENTS, 'slug = {:slug}', { slug })) return
    const row = new Record(tx.findCollectionByNameOrId(EVENTS))
    row.set('slug', slug); row.set('title', issue.title); row.set('announced_at', pbDate(now))
    tx.save(row)
    announced = true
  })
  return { announced, slug }
}

// Do not use a global contact PATCH or delete the contact. Check global suppression before
// adding; a previous provider opt-out isn't inferred to be permission to change it.
function applyEmailChoice(request, address, wantEmail) {
  const path = '/contacts/' + encodeURIComponent(address)
  const membership = path + '/segments/' + atlasSegment
  let contact = request('GET', path)
  if (contact.statusCode === 404) {
    if (!wantEmail) return 'synced'
    const created = request('POST', '/contacts', { email: address })
    if (created.statusCode >= 200 && created.statusCode < 300) {
      contact = request('GET', path)
    } else {
      // Concurrent imports/ambiguous duplicate responses may mean the contact already exists.
      contact = request('GET', path)
    }
  }
  if (contact.statusCode !== 200 || !contact.json || typeof contact.json.unsubscribed !== 'boolean') return 'error'
  if (wantEmail && contact.json.unsubscribed) return 'suppressed'
  if (!wantEmail) {
    const removed = request('DELETE', membership)
    return (removed.statusCode >= 200 && removed.statusCode < 300) || removed.statusCode === 404 ? 'synced' : 'error'
  }
  const added = request('POST', membership)
  return added.statusCode >= 200 && added.statusCode < 300 ? 'synced' : 'error'
}

function processEmail(app, apiKey, providerRequest) {
  if (!apiKey) return // requests remain pending until the deployment is configured
  const now = new Date()
  let job
  app.runInTransaction(tx => {
    const row = first(tx, PREFS, 'email_state = "pending" && (email_lease = "" || email_lease < {:now})', { now: pbDate(now) })
    if (!row) return
    const address = row.getString('email_address')
    const user = tx.findRecordById('users', row.getString('user'))
    if (!address || address !== verifiedEmail(user)) {
      row.set('email_state', 'verification_required')
      tx.save(row)
      return
    }
    const lease = $security.randomString(20)
    row.set('email_lease_id', lease)
    row.set('email_lease', pbDate(new Date(now.getTime() + 60000)))
    tx.save(row)
    job = { id: row.id, version: row.getString('email_job'), lease, address, on: row.getString('email_choice') === 'on' }
  })
  if (!job) return
  let state = 'error'
  try { state = applyEmailChoice(providerRequest, job.address, job.on) } catch { /* expose retry; do not log addresses or provider bodies */ }
  app.runInTransaction(tx => {
    const row = tx.findRecordById(PREFS, job.id)
    if (row.getString('email_lease_id') !== job.lease) return
    if (row.getString('email_job') === job.version) row.set('email_state', state)
    row.set('email_lease', ''); row.set('email_lease_id', '')
    tx.save(row)
  })
}

module.exports = { atlasArchive, snapshot, savePreferences, markRead, announce, eligiblePublication, applyEmailChoice, processEmail }
