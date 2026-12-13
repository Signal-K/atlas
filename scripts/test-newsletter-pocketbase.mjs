// Run with the path to a local PocketBase >= 0.23 JSVM binary. This creates
// a fresh database and mocks the external services; no live credentials or writes.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, mkdir, copyFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:net'

const executable = process.argv[2]
if (!executable) throw new Error('Usage: node scripts/test-newsletter-pocketbase.mjs /path/to/pocketbase')
const scratch = await mkdtemp(join(tmpdir(), 'atlas-newsletter-test-'))
const dirs = { data: join(scratch, 'db'), migrations: join(scratch, 'migrations'), hooks: join(scratch, 'hooks') }
const opts = [`--dir=${dirs.data}`, `--migrationsDir=${dirs.migrations}`, `--hooksDir=${dirs.hooks}`]
const password = randomBytes(16).toString('hex')
const adminEmail = 'atlas-local-admin@example.test'
const port = await new Promise(resolve => {
  const server = createServer()
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)) })
})
const portURL = `http://127.0.0.1:${port}`
let processHandle
let logs = ''
try {
  for (const directory of Object.values(dirs)) await mkdir(directory)
  await copyFile(new URL('../pocketbase/migrations/20261213121000_atlas_newsletter_channels.js', import.meta.url), join(dirs.migrations, '20261213121000_atlas_newsletter_channels.js'))
  for (const name of ['atlas-newsletter.js', 'atlas-newsletter.pb.js']) {
    await copyFile(new URL('../pocketbase/pb_hooks/' + name, import.meta.url), join(dirs.hooks, name))
  }
  await writeFile(join(dirs.hooks, 'fixture-only.pb.js'), `
    routerAdd('POST', '/fixture/announce', (e) => {
      const svc = require(__hooks + '/atlas-newsletter.js')
      const now = new Date(Date.now() + 3000)
      const slug = now.toISOString().slice(0, 10)
      return e.json(200, svc.announce(e.app, slug, () => ({
        version: 1, issues: [{ slug, published: slug, title: 'Synthetic test issue', sections: [{}] }]
      }), now))
    }, $apis.requireSuperuserAuth())
    routerAdd('POST', '/fixture/sync/{mode}', (e) => {
      const svc = require(__hooks + '/atlas-newsletter.js')
      const calls = []
      const mode = e.request.pathValue('mode')
      svc.processEmail(e.app, 'test-only', (method, path) => {
        calls.push({ method, path })
        if (mode === 'error' && method !== 'GET') return {statusCode: 503}
        return method === 'GET'
          ? {statusCode: 200, json: {unsubscribed: mode === 'suppressed'}}
          : {statusCode: 200}
      })
      return e.json(200, {calls})
    }, $apis.requireSuperuserAuth())
  `)
  execFileSync(executable, ['migrate', 'up', ...opts])
  execFileSync(executable, ['superuser', 'upsert', adminEmail, password, ...opts])
  processHandle = spawn(executable, ['serve', `--http=127.0.0.1:${port}`, ...opts], {
    env: { ...process.env, ATLAS_NEWSLETTER_RESEND_API_KEY: '' },
  })
  processHandle.stdout.on('data', chunk => { logs += chunk })
  processHandle.stderr.on('data', chunk => { logs += chunk })
  async function api(path, { token, method = 'GET', body, status = 200 } = {}) {
    const res = await fetch(portURL + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const obj = await res.json()
    assert.equal(res.status, status, path + ' ' + JSON.stringify(obj))
    return obj
  }
  const until = Date.now() + 10_000
  for (;;) {
    try { await api('/api/health'); break } catch (err) {
      if (Date.now() > until) throw err
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }
  const login = async (collection, identity) => (await api(`/api/collections/${collection}/auth-with-password`, { method: 'POST', body: { identity, password } })).token
  const admin = await login('_superusers', adminEmail)
  async function addUser(email, verified) {
    await api('/api/collections/users/records', { method: 'POST', token: admin, body: { email, password, passwordConfirm: password, verified } })
    return login('users', email)
  }
  const first = await addUser('reader-one@example.test', true)
  const second = await addUser('reader-two@example.test', true)
  const unverified = await addUser('reader-three@example.test', false)
  const path = '/atlas/newsletter/preferences'
  const get = token => api(path, { token })
  const change = (token, body, status) => api(path, { token, method: 'POST', body, status })
  await api(path, { status: 401 })
  await api('/api/collections/atlas_newsletter_preferences/records', { token: first, status: 403 })
  await api('/atlas/newsletter/announce', { token: first, method: 'POST', body: { slug: '2026-12-11' }, status: 403 })
  assert.deepEqual(await get(first), { revision: 0, inApp: false, emailChoice: 'unset', emailState: 'unset', verifiedEmail: true, unread: [] })
  let a = await change(first, { revision: 0, inApp: true })
  assert.equal(a.emailChoice, 'unset')
  const sync = mode => api('/fixture/sync/' + mode, { method: 'POST', token: admin })
  assert.deepEqual((await sync('ok')).calls, [])
  await change(first, { revision: 0, email: true }, 400) // stale revision
  await change(unverified, { revision: 0, email: true }, 400)
  const issue = await api('/fixture/announce', { token: admin, method: 'POST' })
  assert.equal(issue.announced, true)
  assert.equal((await api('/fixture/announce', { token: admin, method: 'POST' })).announced, false)
  assert.deepEqual((await get(first)).unread.map(issue => issue.title), ['Synthetic test issue'])
  assert.deepEqual((await get(second)).unread, [])
  await new Promise(resolve => setTimeout(resolve, 3100))
  assert.deepEqual((await change(second, { revision: 0, inApp: true })).unread, [])
  assert.deepEqual((await api('/atlas/newsletter/read', { token: first, method: 'POST', body: { slug: issue.slug } })).unread, [])
  assert.deepEqual((await api('/atlas/newsletter/read', { token: first, method: 'POST', body: { slug: issue.slug } })).unread, [])

  a = await change(first, { revision: a.revision, email: true })
  assert.equal(a.emailState, 'pending')
  assert.deepEqual((await sync('suppressed')).calls.map(call => call.method), ['GET'])
  a = await get(first)
  assert.equal(a.emailState, 'suppressed')
  assert.deepEqual((await sync('ok')).calls, [])
  a = await change(first, { revision: a.revision, email: false })
  assert.deepEqual((await sync('error')).calls.map(call => call.method), ['GET', 'DELETE'])
  a = await get(first)
  assert.equal(a.emailState, 'error')
  a = await change(first, { revision: a.revision, retryEmail: true })
  assert.equal(a.emailState, 'pending')
  assert.deepEqual((await sync('ok')).calls.map(call => call.method), ['GET', 'DELETE'])
  assert.equal((await get(first)).emailState, 'synced')
  assert.equal((await get(second)).emailChoice, 'unset')
  console.log('Isolated PocketBase consent, suppression, retry, publish dedup, late opt-in and read checks passed.')
} catch (err) {
  if (logs) console.error(logs)
  throw err
} finally {
  if (processHandle) {
    processHandle.kill()
    await new Promise(resolve => processHandle.once('close', resolve))
  }
  await rm(scratch, { recursive: true, force: true })
}
