import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { eventFeedImage, fallbackSlugForKind, kindFeedImage, showerFeedImage, targetFeedImage } from '../src/lib/feedImages.ts'
import { FEED_IMAGE_CREDITS } from '../src/lib/feedImageCredits.ts'

const localPath = slug => new URL(`../public/feed/${slug}.jpg`, import.meta.url)
const allKinds = ['eclipse', 'moon_phase', 'planet_event', 'conjunction', 'meteor_shower', 'fireball', 'iss_pass', 'satellite_flare', 'aurora', 'solar_flare', 'comet', 'asteroid_approach', 'deep_sky', 'telescope_target', 'bright_star', 'night_sky_guide', 'local_night_sky', 'light_pollution_campaign', 'unknown_kind']

test('every sky-event kind resolves to a bundled photo that exists on disk', () => {
  for (const kind of allKinds) {
    const image = kindFeedImage(kind)
    const slug = image.url.replace('/feed/', '').replace('.jpg', '')
    assert.ok(existsSync(localPath(slug)), `missing bundled image for ${kind}: ${image.url}`)
    assert.ok(existsSync(localPath(image.fallback.replace('/feed/', '').replace('.jpg', ''))), `missing fallback for ${kind}`)
    assert.ok(image.credit.length > 1)
    assert.ok(image.license.length > 1)
  }
  assert.equal(fallbackSlugForKind('eclipse', 'moon'), 'eclipse-lunar')
  assert.equal(fallbackSlugForKind('eclipse', 'sun'), 'eclipse-solar')
  assert.equal(fallbackSlugForKind('meteor_shower', 'geminids'), 'meteor-geminids')
})

test('event covers prefer target matches, then remote images, then a kind fallback', () => {
  assert.equal(eventFeedImage({ kind: 'conjunction', target: 'moon-jupiter' }).url, '/feed/planet-jupiter.jpg')
  assert.equal(eventFeedImage({ kind: 'planet_event', target: 'saturn' }).url, '/feed/planet-saturn.jpg')
  assert.equal(eventFeedImage({ kind: 'moon_phase', target: 'moon' }).url, '/feed/moon.jpg')
  assert.equal(eventFeedImage({ kind: 'meteor_shower', target: 'eta-aquariids' }).url, '/feed/meteor-eta-aquariids.jpg')
  assert.equal(eventFeedImage({ kind: 'meteor_shower', target: 'southern_taurids' }).url, '/feed/meteor-taurids.jpg')
  assert.equal(eventFeedImage({ kind: 'meteor_shower', target: 'northern_taurids' }).url, '/feed/meteor-taurids.jpg')
  assert.equal(eventFeedImage({ kind: 'eclipse', target: 'moon' }).url, '/feed/eclipse-lunar.jpg')
  assert.equal(eventFeedImage({ kind: 'eclipse', target: 'sun' }).url, '/feed/eclipse-solar.jpg')
  assert.equal(eventFeedImage({ kind: 'planet_event', target: 'moon' }).url, '/feed/moon.jpg')
  assert.equal(eventFeedImage({ kind: 'telescope_target', target: 'star-sirius' }).url, '/feed/star-sirius.jpg')
  assert.equal(eventFeedImage({ kind: 'deep_sky', target: 'm51' }).url, '/feed/m51.jpg')

  const remote = eventFeedImage({ kind: 'deep_sky', target: 'custom-unknown', title: 'Mystery object', imageUrl: 'https://example.test/photo.jpg', imageCredit: 'Example Observatory' })
  assert.equal(remote.url, 'https://example.test/photo.jpg')
  assert.equal(remote.credit, 'Example Observatory')
  assert.ok(remote.fallback.startsWith('/feed/') && existsSync(localPath(remote.fallback.replace('/feed/', '').replace('.jpg', ''))))

  const unknown = eventFeedImage({ kind: 'asteroid_approach', target: '99942-apophis', title: 'Apophis flyby' })
  assert.equal(unknown.url, '/feed/asteroid.jpg')
})

test('dictionary targets and meteor showers always get an existing local photo', () => {
  const samples = [
    { id: 'body-mars', kind: 'planet' },
    { id: 'body-moon', kind: 'moon' },
    { id: 'star-sirius', kind: 'star' },
    { id: 'm31', kind: 'galaxy' },
    { id: 'ngc3372', kind: 'nebula' },
    { id: 'omega-centauri', kind: 'globular cluster' },
    { id: 'unknown-object', kind: 'galaxy' },
  ]
  for (const target of samples) {
    const image = targetFeedImage(target)
    const slug = image.url.replace('/feed/', '').replace('.jpg', '')
    assert.ok(existsSync(localPath(slug)), `missing target image for ${target.id}: ${image.url}`)
  }
  assert.equal(targetFeedImage({ id: 'm31', kind: 'galaxy' }).url, '/feed/m31.jpg')
  assert.equal(targetFeedImage({ id: 'body-mars', kind: 'planet' }).url, '/feed/planet-mars.jpg')
  assert.equal(showerFeedImage({ name: 'Geminids', id: 'geminids-2026' }).url, '/feed/meteor-geminids.jpg')
  assert.equal(showerFeedImage({ name: 'Taurids', id: 'taurids-2026' }).url, '/feed/meteor-taurids.jpg')
  assert.equal(showerFeedImage({ name: 'Unknown shower' }).url, '/feed/meteor-perseids.jpg')
})

test('every bundled photo has a credit, a real license and a source link', () => {
  const files = readdirSync(new URL('../public/feed', import.meta.url)).filter(name => name.endsWith('.jpg')).sort()
  const credits = readFileSync(new URL('../public/feed/CREDITS.md', import.meta.url), 'utf8')
  assert.ok(files.length >= 63, `expected the sourced photo set, got ${files.length}`)
  for (const file of files) {
    const slug = file.replace('.jpg', '')
    assert.ok(existsSync(localPath(slug)))
    const entry = FEED_IMAGE_CREDITS[slug]
    assert.ok(entry, `missing TypeScript credit entry for ${slug}`)
    assert.ok(entry.credit.length > 1, `credit missing for ${slug}`)
    assert.ok(entry.license.length > 1 && entry.license !== 'Wikimedia Commons', `license missing for ${slug}`)
    const escaped = file.replace('.', '\\.')
    assert.match(credits, new RegExp(`\\| ${escaped} \\|`), `CREDITS.md missing ${file}`)
    assert.match(credits, new RegExp(`\\| ${escaped} \\|[^\\n]*\\[Commons\\]\\(https://commons\\.wikimedia\\.org/`), `source link missing for ${file}`)
  }
})
