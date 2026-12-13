/// <reference path="../pb_data/types.d.ts" />
routerAdd('GET', '/atlas/newsletter/preferences', (e) => {
  return e.json(200, require(`${__hooks}/atlas-newsletter.js`).snapshot(e.app, e.auth))
}, $apis.requireAuth('users'))

routerAdd('POST', '/atlas/newsletter/preferences', (e) => {
  let data
  try { data = JSON.parse(readerToString(e.request.body)) } catch { throw new BadRequestError('Invalid preferences.') }
  if (!data || typeof data !== 'object' || !Number.isInteger(data.revision) || data.revision < 0
    || Object.keys(data).some(key => !['revision', 'inApp', 'email', 'retryEmail'].includes(key))
    || ['inApp', 'email', 'retryEmail'].some(key => data[key] !== undefined && typeof data[key] !== 'boolean')
    || !['inApp', 'email', 'retryEmail'].some(key => data[key] !== undefined)) throw new BadRequestError('Invalid preferences.')
  return e.json(200, require(`${__hooks}/atlas-newsletter.js`).savePreferences(e.app, e.auth, data))
}, $apis.requireAuth('users'))

routerAdd('POST', '/atlas/newsletter/read', (e) => {
  const data = new DynamicModel({ slug: '' })
  e.bindBody(data)
  return e.json(200, require(`${__hooks}/atlas-newsletter.js`).markRead(e.app, e.auth, data.slug))
}, $apis.requireAuth('users'))

routerAdd('POST', '/atlas/newsletter/announce', (e) => {
  const data = new DynamicModel({ slug: '' })
  e.bindBody(data)
  const service = require(`${__hooks}/atlas-newsletter.js`)
  return e.json(200, service.announce(e.app, data.slug, () => {
    const source = $http.send({ url: service.atlasArchive, method: 'GET', timeout: 5 })
    return source.statusCode === 200 ? source.json : null
  }))
}, $apis.requireSuperuserAuth())

cronAdd('atlasNewsletterEmail', '* * * * *', () => {
  const key = $os.getenv('ATLAS_NEWSLETTER_RESEND_API_KEY')
  require(`${__hooks}/atlas-newsletter.js`).processEmail($app, key, (method, path, body) => {
    return $http.send({
      url: 'https://api.resend.com' + path, method, timeout: 5,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  })
})
