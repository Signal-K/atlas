// Local parity for the observation fields the client writes in sync.ts and
// sharing.ts. The earlier local migrations only declared observed_at/note and
// a few later additions, so local PocketBase silently dropped titles, devices,
// ratings, location, public flags and photos. Public shares also stayed hidden
// from signed-out visitors because viewRule was owner-only.
//
// Every add is guarded so a deployment whose backend already created these
// columns/fields is left untouched.
migrate((app) => {
  const observations = app.findCollectionByNameOrId('atlas_observations')
  const ensure = (name, make) => {
    if (!observations.fields.getByName(name)) observations.fields.add(make())
  }

  let skyEventsId = ''
  try {
    skyEventsId = app.findCollectionByNameOrId('sky_events').id
  } catch {
    // A database without the local sky_events collection falls back to text.
  }
  if (skyEventsId) {
    ensure('event', () => new RelationField({
      name: 'event',
      collectionId: skyEventsId,
      maxSelect: 1,
      cascadeDelete: false,
    }))
  } else {
    ensure('event', () => new TextField({ name: 'event', max: 64 }))
  }

  ensure('target_name', () => new TextField({ name: 'target_name', max: 200 }))
  ensure('device_used', () => new TextField({ name: 'device_used', max: 255 }))
  ensure('camera_recipe_used', () => new TextField({ name: 'camera_recipe_used', max: 500 }))
  ensure('location_label', () => new TextField({ name: 'location_label', max: 255 }))
  ensure('condition_summary', () => new TextField({ name: 'condition_summary', max: 2000 }))
  ensure('attempt_rating', () => new SelectField({
    name: 'attempt_rating',
    maxSelect: 1,
    values: ['poor', 'ok', 'good', 'great'],
  }))
  ensure('public', () => new BoolField({ name: 'public' }))
  ensure('photo', () => new FileField({
    name: 'photo',
    maxSelect: 1,
    maxSize: 10 * 1024 * 1024,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/gif'],
  }))

  const ownerRule = 'user = @request.auth.id'
  const publicRule = 'public = true || user = @request.auth.id'
  observations.listRule = publicRule
  observations.viewRule = publicRule
  observations.createRule = ownerRule
  observations.updateRule = ownerRule
  observations.deleteRule = ownerRule
  app.save(observations)
}, (app) => {
  const observations = app.findCollectionByNameOrId('atlas_observations')
  for (const name of [
    'event',
    'target_name',
    'device_used',
    'camera_recipe_used',
    'location_label',
    'condition_summary',
    'attempt_rating',
    'public',
    'photo',
  ]) {
    const field = observations.fields.getByName(name)
    if (field) observations.fields.removeById(field.id)
  }
  const ownerRule = 'user = @request.auth.id'
  observations.listRule = ownerRule
  observations.viewRule = ownerRule
  observations.createRule = ownerRule
  observations.updateRule = ownerRule
  observations.deleteRule = ownerRule
  app.save(observations)
})
