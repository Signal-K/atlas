migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const owner = name => ({ name, type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true })
  // Null rules keep private state, provider synchronization and publication writes behind the routes.
  app.save(new Collection({
    name: 'atlas_newsletter_preferences', type: 'base',
    fields: [
      owner('user'), { name: 'revision', type: 'number', onlyInt: true, min: 0 },
      { name: 'in_app', type: 'bool' }, { name: 'in_app_since', type: 'date' },
      { name: 'email_choice', type: 'select', maxSelect: 1, values: ['on', 'off'] },
      { name: 'email_state', type: 'select', maxSelect: 1, values: ['pending', 'synced', 'error', 'suppressed', 'verification_required'] },
      { name: 'email_address', type: 'text', max: 254 }, { name: 'email_job', type: 'text', max: 40 },
      { name: 'email_lease', type: 'date' }, { name: 'email_lease_id', type: 'text', max: 40 },
    ],
    indexes: ['CREATE UNIQUE INDEX atlas_newsletter_preferences_user_unique ON atlas_newsletter_preferences (user)'],
  }))
  app.save(new Collection({
    name: 'atlas_newsletter_publications', type: 'base',
    fields: [
      { name: 'slug', type: 'text', required: true, max: 10 }, { name: 'title', type: 'text', required: true, max: 160 },
      { name: 'announced_at', type: 'date', required: true },
    ],
    indexes: ['CREATE UNIQUE INDEX atlas_newsletter_publications_slug_unique ON atlas_newsletter_publications (slug)'],
  }))
  app.save(new Collection({
    name: 'atlas_newsletter_reads', type: 'base',
    fields: [owner('user'), { name: 'slug', type: 'text', required: true, max: 10 }],
    indexes: ['CREATE UNIQUE INDEX atlas_newsletter_reads_user_slug_unique ON atlas_newsletter_reads (user, slug)'],
  }))
}, (app) => {
  for (const name of ['atlas_newsletter_reads', 'atlas_newsletter_publications', 'atlas_newsletter_preferences']) {
    app.delete(app.findCollectionByNameOrId(name))
  }
})
