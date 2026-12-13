#!/usr/bin/env node
// Seeds a LOCAL Atlas PocketBase with one dev account and a trip plan built by
// the real planner (src/lib/tripTransport.ts), one trip per travel mode.
//
// This is development tooling only. It refuses non-local URLs unless
// --force is given, because it creates a user and writes trip rows.
//
//   node scripts/seed-dev-trips.mjs --reset
//
// Env:
//   PB_URL              default http://127.0.0.1:8094
//   PB_ADMIN_EMAIL      superuser email (required to create the dev user / set entitled)
//   PB_ADMIN_PASSWORD   superuser password
//   SEED_LAT / SEED_LON / SEED_LABEL
//   SEED_USER_EMAIL / SEED_USER_PASSWORD (default dev@atlas.local / atlasdev123)
import { planTripsOnLand, tripOptionSaveInput } from '../src/lib/tripTransport.ts'

const args = process.argv.slice(2)
const force = args.includes('--force')
const reset = args.includes('--reset')

const pbUrl = (process.env.PB_URL ?? 'http://127.0.0.1:8094').replace(/\/$/, '')
const adminEmail = process.env.PB_ADMIN_EMAIL
const adminPassword = process.env.PB_ADMIN_PASSWORD
const userEmail = process.env.SEED_USER_EMAIL ?? 'dev@atlas.local'
const userPassword = process.env.SEED_USER_PASSWORD ?? 'atlasdev123'
const origin = {
  label: process.env.SEED_LABEL ?? 'Tallinn',
  lat: Number(process.env.SEED_LAT ?? 59.437),
  lon: Number(process.env.SEED_LON ?? 24.7536),
}
const timeZone = process.env.SEED_TIMEZONE ?? Intl.DateTimeFormat().resolvedOptions().timeZone

const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?\b/.test(pbUrl)
if (!isLocal && !force) {
  console.error(`Refusing to seed ${pbUrl}: it is not a local PocketBase. Use --force only on a disposable instance.`)
  process.exit(1)
}
if (!adminEmail || !adminPassword) {
  console.error('PB_ADMIN_EMAIL and PB_ADMIN_PASSWORD are required (PocketBase superuser).')
  console.error('Create one once with: pocketbase superuser create admin@atlas.local <password> --dir <dataDir>')
  process.exit(1)
}

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${pbUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  const json = text ? JSON.parse(text) : null
  if (!res.ok) {
    throw new Error(`${method} ${path} failed (${res.status}): ${json?.message ?? text}`)
  }
  return json
}

function escapeFilter(value) {
  return String(value).replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// Next Saturday, so seeded trips are in the future and visible in "Your plan".
function nextWeekend() {
  const start = new Date()
  start.setHours(12, 0, 0, 0)
  const daysUntilSaturday = (6 - start.getDay() + 7) % 7 || 7
  start.setDate(start.getDate() + daysUntilSaturday)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { startDate: dateKey(start), endDate: dateKey(end) }
}

async function main() {
  const auth = await api('/api/collections/_superusers/auth-with-password', {
    method: 'POST',
    body: { identity: adminEmail, password: adminPassword },
  })
  const token = auth.token

  let user = (await api(
    `/api/collections/users/records?perPage=1&filter=${encodeURIComponent(`email = "${escapeFilter(userEmail)}"`)}`,
    { token },
  )).items[0]

  if (!user) {
    user = await api('/api/collections/users/records', {
      method: 'POST',
      token,
      body: {
        email: userEmail,
        password: userPassword,
        passwordConfirm: userPassword,
        verified: true,
        name: 'Atlas dev',
        entitled: true,
      },
    })
  } else if (!user.entitled) {
    // Trip planning is a Sky Pass surface in the UI; a local dev account needs it.
    user = await api(`/api/collections/users/records/${user.id}`, { method: 'PATCH', token, body: { entitled: true } })
  }

  const existing = await api(
    `/api/collections/atlas_trip_plans/records?perPage=200&filter=${encodeURIComponent(`user = "${escapeFilter(user.id)}"`)}`,
    { token },
  )

  // Confirm the trip-plan migration ran, with a message that says what to do.
  try {
    await api(`/api/collections/atlas_trip_plans/records?perPage=1&filter=${encodeURIComponent('travel_mode != ""')}`, { token })
  } catch (error) {
    console.error(String(error.message))
    console.error('The travel_mode/origin_json migration is not applied. Restart the local PocketBase so it applies pocketbase/migrations.')
    process.exit(1)
  }

  if (existing.items.length > 0) {
    if (!reset) {
      console.log(JSON.stringify({
        mode: 'skipped',
        reason: `${userEmail} already has ${existing.items.length} trip(s). Re-run with --reset to replace them.`,
      }, null, 2))
      return
    }
    for (const record of existing.items) {
      await api(`/api/collections/atlas_trip_plans/records/${record.id}`, { method: 'DELETE', token })
    }
  }

  const { startDate, endDate } = nextWeekend()
  const created = []
  for (const mode of ['cycling', 'transit', 'car']) {
    const plan = await planTripsOnLand(origin.lat, origin.lon, mode, 3)
    const option = plan?.options[0]
    if (!plan || !option) {
      created.push({ mode, skipped: plan?.landUnconfirmed ? 'land check unavailable' : 'no dark-sky place on land inside this reach' })
      continue
    }
    const input = tripOptionSaveInput(
      option,
      { label: origin.label, lat: origin.lat, lon: origin.lon, bortle: plan.origin.bortleClass, source: 'manual' },
      startDate,
      endDate,
      timeZone,
    )
    const record = await api('/api/collections/atlas_trip_plans/records', {
      method: 'POST',
      token,
      body: {
        user: user.id,
        start_date: input.startDate,
        end_date: input.endDate,
        legs_json: JSON.stringify(input.legs),
        equipment_json: JSON.stringify(input.equipment),
        interests_json: JSON.stringify(input.interests),
        guide_json: '{}',
        travel_mode: input.travelMode,
        origin_json: JSON.stringify(input.origin),
      },
    })
    created.push({
      id: record.id,
      mode,
      destination: option.site.name,
      dates: `${startDate} to ${endDate}`,
      bortle: `${plan.origin.bortleClass} -> ${option.destinationBortle}`,
      distanceKm: Math.round(option.distanceKm),
      travelMinutes: option.travelMinutes,
    })
  }

  console.log(JSON.stringify({
    mode: 'applied',
    pocketbase: pbUrl,
    user: { id: user.id, email: userEmail, password: userPassword, entitled: true },
    origin,
    created,
  }, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
