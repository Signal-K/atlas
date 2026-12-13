// Trip planning, first slice: a saved trip now records how the user gets
// there and the light pollution at home, and one account can keep several
// trips in its plan (the old unique index on `user` allowed only one).
migrate((app) => {
  const tripPlans = app.findCollectionByNameOrId('atlas_trip_plans')

  // travel_mode ids must match TRAVEL_MODES in src/lib/tripTransport.ts and
  // TravelMode in ios/AtlasCore/Sources/AtlasCore/TripPlanner.swift.
  tripPlans.fields.add(
    new SelectField({
      name: 'travel_mode',
      maxSelect: 1,
      values: ['cycling', 'transit', 'car'],
    }),
  )
  // Snapshot of the search that produced this trip:
  // { label, lat, lon, bortle, destinationBortle, distanceKm, travelMinutes, source }
  tripPlans.fields.add(
    new TextField({
      name: 'origin_json',
    }),
  )

  // Drop the one-trip-per-user rule. A plan is a list: a weekend away this
  // month and another next month must both be saveable, and the app resolves
  // which one is in force from its dates.
  tripPlans.indexes = tripPlans.indexes
    .filter((index) => !index.includes('idx_atlas_trip_plans_user'))
    .concat([
      'CREATE INDEX idx_atlas_trip_plans_user_dates ON atlas_trip_plans (user, start_date)',
    ])

  app.save(tripPlans)
}, (app) => {
  const tripPlans = app.findCollectionByNameOrId('atlas_trip_plans')
  try {
    tripPlans.fields.removeByName('travel_mode')
  } catch {
    // Field may already be absent.
  }
  try {
    tripPlans.fields.removeByName('origin_json')
  } catch {
    // Field may already be absent.
  }
  tripPlans.indexes = tripPlans.indexes
    .filter((index) => !index.includes('idx_atlas_trip_plans_user_dates'))
    .concat([
      'CREATE UNIQUE INDEX idx_atlas_trip_plans_user ON atlas_trip_plans (user)',
    ])
  app.save(tripPlans)
})
