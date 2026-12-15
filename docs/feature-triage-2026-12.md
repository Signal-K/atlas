# Feature triage, December 2026

Basis: an end-user audit of the local web app on 15 December 2026, plus the
backlog notes in `outbox/`. This page records what shipped in this pass and
what is deferred or blocked, with the evidence for each decision.

## Shipped in this pass

### Guides and shared components

- **Meteor shower guide** (`src/components/MeteorShowers.tsx`,
  `src/lib/meteorShowers.mjs`, `src/data/meteor-showers-2027.json`). Added the
  IMO 2027 calendar (10 showers, source
  `https://www.imo.net/files/meteor-shower/cal2027.pdf`) alongside 2026.
  Status now comes from activity dates: `Active now`, `Upcoming · starts …`
  or `Activity ended`. Year headings group the list. The "best local dark
  window" only appears within 14 days of the shower; earlier showers say when
  it will be calculated. Peak times show in local time, dates are formatted
  (no raw ISO), and the detail view no longer repeats the "Open details" link.
- **Event viewing guide** (`src/components/EventGuide.tsx`,
  `src/lib/eventGuide.ts`). The event detail sheet now renders computed steps
  for the chosen location: local timing, moon interference, radiant
  constellation, safe viewing for solar and lunar eclipses, and comet
  binocular/dark-adaptation steps. The hard-coded Orionids date text is gone.
  Added to the `/app/inspect` workbench.
- **Sky navigation diagram** (`src/components/SkyNavigationGuide.tsx`).
  Redrew the SVG so labels no longer overlap the dome, altitude arc or
  horizon. Altitude arc reads 45° in the example. Added to the Skills tree.
- **Deep-sky Tonight how-to copy** (`src/lib/deepSkyTonight.ts`). Naked-eye
  picks no longer tell the observer to use binoculars; each gear profile has
  matching instructions. Golden pick lists are unchanged.

### Journal / scrapbook (`story-journal-rich-entry-editor`)

- Rich entry editor (`src/components/JournalEntrySheet.tsx`): title, notes,
  observed date/time, result (`saw`, `partial`, `missed`, `clouded`,
  `photographed`), viewing quality, location, gear/device, camera recipe,
  conditions, comma-separated tags, linked sky event, and photo add, replace
  or remove. Top of the form stays as quick as the old title + notes form.
- Entry cards (`src/components/JournalEntryCard.tsx`, `JournalView.tsx`):
  result and rating badges, tags, details, linked-event button back to the
  event sheet, public/private state, copy public link, make private, edit.
  Filters for result, tag and sharing state combine with the existing search.
- Saving (`src/lib/journalStore.ts`, `src/lib/sync.ts`, `src/lib/syncQueue.ts`,
  `src/lib/sharing.ts`): local-first save, then create or a known-fields-only
  PocketBase update with a queued retry. Journal-only fields (`result`, `tags`)
  stay local so an unknown remote field cannot reject the row. Photo removal
  clears both PocketBase and R2 locations. Unsharing flips `public` back off
  and closes the public page at once.
- CSV export (`src/lib/observationExport.ts`) now includes result, tags and
  public state.

### Skills tree and level card

- `src/components/SkillsTree.tsx` now reads real evidence: onboarding
  experience level, favourite event types, purpose chips, active trip plan,
  resolved sighting kinds, recipe opens and the first-tour badge. It builds
  and evaluates the three-step path from that profile and shows the level
  card: level, total points, points to next level, four skill meters and
  milestone progress. Completed steps still read `Experienced`.

## Remaining outbox stories

The outbox index (`outbox/README.md`) marks most stories `done` or
`done (pre-existing)`. This pass leaves those as recorded and does not redo
them. The open or notable rows:

| Story | Outbox status | Triage status on 15 Dec 2026 |
| --- | --- | --- |
| `story-journal-rich-entry-editor` | backlog | Implemented the rich editor, entry card, linked event, photo edit/remove, filters and public share/unshare. Saved archive views and map browse remain deferred. |
| `story-daily-transit-in-app-feed` | backlog | Deferred; CMS returned zero published articles. |
| `story-daily-transit-articles` | done | Article reading is separate; the in-app feed is blocked by the empty CMS. |
| `story-ai-photo-captions` | blocked | Blocked on the Anthropic key and Sky Pass enablement. |
| `story-space-weather-donki` | blocked | Blocked on NASA DONKI enablement and a key. |
| `story-new-keyless-event-sources` | done | Asteroid close-approach and fireball sources are already in the ingest list; no code change this pass, verify live ingest separately. |
| `story-entitlement-checkout-fallback-flake` | backlog | Still a known flake in `entitlement-refresh.spec.ts`; untouched. |
| `epic-event-data-expansion` | in-progress | Keyless sources done; DONKI still blocked. |
| `epic-camera-and-photo-guidance` | in-progress | AI captions blocked; condition-aware recipes and baseline recipe already done. |
| `epic-ci-test-reliability` | in-progress | The missing `e2e/pocketbase-write-actions.spec.ts` gate is recorded below. |

## Deferred or blocked

| Item | Source | Status | Why |
| --- | --- | --- | --- |
| Daily Transit in-app feed | `outbox/story-daily-transit-in-app-feed.md` | Deferred | The TDT CMS API (`https://signal-k-saily.fly.dev/api/collections/cms_articles/records?filter=status="published"`) returned `totalItems: 0` on 15 December 2026. There is no published content to render; an empty feed would be worse than none. Revisit when editorial content is published or an API key is issued. |
| AI photo captions | `outbox/story-ai-photo-captions.md` | Blocked | Needs `ANTHROPIC_API_KEY` on the PocketBase hook and a Sky Pass session. Neither is configured in the local environment, so it cannot be built or checked end to end here. Entry photos can still be edited and shared without it. |
| DONKI space-weather and aurora events | `outbox/` space-weather notes | Blocked | Needs a NASA API key and verification of the live DONKI endpoint against the ingest schema. No key is configured locally. |
| Write-action e2e gate | `package.json` `test:e2e:writes` | Deferred | The script points to `e2e/pocketbase-write-actions.spec.ts`, which is not in the repository, and no `E2E_WRITE_TESTS` reference exists in `e2e/`. Needs a non-production PocketBase fixture before the gate is safe to restore. |
| Community-night attendance stub | `outbox/epic-onboarding.md`, `story-journal-rich-entry-editor.md` | Deferred | Needs a product decision on a self-reported attendance record. The Skills tree shows the community milestone as locked rather than counting the guided tour as a community night. |
| Curated journal archive views | `outbox/story-journal-rich-entry-editor.md` | Partly done | Result, tag, sharing and text filters work now. Named saved views, map browse and full-text archive are not built. |
| Live Clerk sign-in check | Earlier audit notes | Not checked | Local build has no `VITE_CLERK_PUBLISHABLE_KEY`; only the unconfigured auth branch is testable here. PocketBase email/password flows were tested locally. |
