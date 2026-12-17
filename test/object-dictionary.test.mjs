import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as Astronomy from 'astronomy-engine'
import { DICTIONARY_BY_ID, DICTIONARY_TARGETS, fitsGear, nextObservingSample, observingSamples, targetMatchesQuery } from '../src/lib/objectDictionary.ts'

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
test('web Sky Dictionary has every native stable target ID exactly once', () => {
  const stars = Array.from(source('../ios/AtlasCore/Sources/AtlasCore/BrightStarCatalog.swift').matchAll(/^\s*Star\(id: "([^"]+)"/gm), ([, id]) => `star-${id}`)
  const deepSky = Array.from(source('../ios/AtlasCore/Sources/AtlasCore/Catalog.swift').matchAll(/^\s*DeepSkyObject\(id: "([^"]+)"/gm), ([, id]) => id)
  const dynamicBodies = source('../ios/App/Sky/SkyDictionaryView.swift').match(/let bodies = \[([^\]]+)\]\.map/)?.[1] ?? ''
  const bodies = Array.from(dynamicBodies.matchAll(/"([^"]+)"/g), ([, id]) => `body-${id}`)
  assert.equal(DICTIONARY_TARGETS.length, 1748)
  assert.deepEqual(DICTIONARY_TARGETS.map(({ id }) => id).sort(), [...stars, ...deepSky, ...bodies].sort())
  assert.equal(DICTIONARY_BY_ID.size, DICTIONARY_TARGETS.length)
})

test('objects can be looked up by alias, constellation or normalized name and filter to suitable gear', () => {
  const galaxy = DICTIONARY_BY_ID.get('m31')
  assert.equal(galaxy.name, 'Andromeda Galaxy')
  assert.ok(targetMatchesQuery(galaxy, 'Messier 31'))
  assert.ok(targetMatchesQuery(galaxy, 'andromeda GALAXY'))
  assert.ok(!targetMatchesQuery(galaxy, 'Crab Nebula'))
  assert.ok(fitsGear(galaxy, 'Naked eye'))
  const crab = DICTIONARY_BY_ID.get('m1')
  assert.ok(!fitsGear(crab, 'Naked eye'))
  assert.ok(fitsGear(crab, 'Telescope'))
})

test('the next geometric sample respects darkness, location, moving bodies and horizon', () => {
  const now = new Date('2026-12-11T12:00:00Z')
  const london = observingSamples({ lat: 51.5, lon: -0.12 }, now)
  const perth = observingSamples({ lat: -31.95, lon: 115.86 }, now)
  const polaris = DICTIONARY_BY_ID.get('star-1alp-umi')
  assert.ok(nextObservingSample(polaris, london))
  assert.equal(nextObservingSample(polaris, perth), null)
  const moon = DICTIONARY_BY_ID.get('body-moon')
  const at = nextObservingSample(moon, perth)
  assert.ok(at >= now && at < new Date('2026-12-18T12:00:00Z'))
  const position = Astronomy.Equator(Astronomy.Body.Moon, at, perth.observer, true, true)
  const sun = Astronomy.Equator(Astronomy.Body.Sun, at, perth.observer, true, true)
  assert.ok(Astronomy.Horizon(at, perth.observer, position.ra, position.dec, 'normal').altitude >= 15)
  assert.ok(Astronomy.Horizon(at, perth.observer, sun.ra, sun.dec, 'normal').altitude <= -12)
})

test('saved Dictionary IDs survive reload-style reads and stay scoped to the guest or account', async () => {
  const storage = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  })
  try {
    const { readSavedTargets, toggleSavedTarget } = await import('../src/lib/dictionarySavedTargets.ts')
    assert.deepEqual(toggleSavedTarget('local', 'm31'), ['m31'])
    assert.deepEqual(readSavedTargets('user-a'), [])
    assert.deepEqual(toggleSavedTarget('user-a', 'body-moon'), ['body-moon'])
    assert.deepEqual(readSavedTargets('user-b'), [])
    assert.deepEqual(readSavedTargets('local'), ['m31'])
    assert.deepEqual(toggleSavedTarget('user-a', 'body-moon'), [])
    assert.deepEqual(readSavedTargets('user-a'), [])
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})

test('account target operations sync across isolated devices, including offline removal and legacy data', async () => {
  const devices = [new Map(), new Map(), new Map()]
  let device = 0
  let online = true
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => devices[device].get(key) ?? null, setItem: (key, value) => devices[device].set(key, value) },
  })
  try {
    const { changeSyncedTarget, readSavedTargets, readSyncedTargetIDs, syncSavedTargets, toggleSavedTarget } =
      await import('../src/lib/dictionarySavedTargets.ts')
    const records = new Map()
    const transport = account => ({
      stillOwns: () => online,
      pull: async () => [...(records.get(account)?.values() ?? [])],
      put: async op => {
        const state = records.get(account) || new Map()
        state.set(op.key, op)
        records.set(account, state)
      },
    })
    assert.ok(DICTIONARY_TARGETS.every(obj => /^[A-Za-z0-9][A-Za-z0-9_-]{0,64}$/.test(obj.id)))
    toggleSavedTarget('local', 'body-moon')
    assert.deepEqual(changeSyncedTarget('user-a', 'm31'), ['m31'])
    await syncSavedTargets('user-a', transport('user-a'))
    device = 1
    await syncSavedTargets('user-b', transport('user-b'))
    assert.deepEqual(readSyncedTargetIDs('user-b'), [])
    await syncSavedTargets('user-a', transport('user-a'))
    assert.deepEqual(readSyncedTargetIDs('user-a'), ['m31'])
    online = false
    assert.deepEqual(changeSyncedTarget('user-a', 'm31'), [])
    await syncSavedTargets('user-a', transport('user-a'))
    online = true
    await syncSavedTargets('user-a', transport('user-a'))
    device = 0
    await syncSavedTargets('user-a', transport('user-a'))
    assert.deepEqual(readSyncedTargetIDs('user-a'), [])
    assert.deepEqual(readSavedTargets('local'), ['body-moon'])

    device = 2
    toggleSavedTarget('user-a', 'm31')
    await syncSavedTargets('user-a', transport('user-a'))
    assert.deepEqual(readSyncedTargetIDs('user-a'), [], 'an older local-only save cannot revive a remote removal')
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else delete globalThis.localStorage
  }
})

test('saved target sync starts another pass when a tap lands during sync', async () => {
  const storage = new Map()
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  })
  try {
    const { changeSyncedTarget, readSyncedTargetIDs, syncSavedTargets } =
      await import('../src/lib/dictionarySavedTargets.ts')
    const scope = 'user-rerun'
    const remote = new Map()
    const putKeys = []
    let pulls = 0
    let markPutStarted
    const putStarted = new Promise(resolve => { markPutStarted = resolve })
    let releasePut
    const putBlocked = new Promise(resolve => { releasePut = resolve })
    const transport = {
      stillOwns: () => true,
      pull: async () => {
        pulls += 1
        return [...remote.values()]
      },
      put: async op => {
        putKeys.push(op.key)
        if (putKeys.length === 1) {
          markPutStarted()
          await putBlocked
        }
        remote.set(op.key, op)
      },
    }

    assert.deepEqual(changeSyncedTarget(scope, 'm31'), ['m31'])
    const first = syncSavedTargets(scope, transport)
    await putStarted
    assert.deepEqual(changeSyncedTarget(scope, 'body-moon').sort(), ['body-moon', 'm31'])
    const second = syncSavedTargets(scope, transport)
    assert.equal(second, first)
    releasePut()
    await first

    assert.equal(pulls, 2, 'the tap starts a second sync pass')
    assert.equal(putKeys.length, 2)
    assert.deepEqual([...remote.keys()].sort(), [...putKeys].sort())
    assert.deepEqual(readSyncedTargetIDs(scope).sort(), ['body-moon', 'm31'])
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else delete globalThis.localStorage
  }
})
