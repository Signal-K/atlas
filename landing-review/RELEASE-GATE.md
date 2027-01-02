# Consolidated release candidate (review only)
This branch is explicitly excluded from automatic Cloudflare deploy. It preserves all three landing options, the latest guest/location continuity, saved objects, mobile primary nav, Learn identity, journal/sync work and normalized deep links. Do not promote a creative variant before review.

## Reproducible isolated integration gate
An isolated private backend review workflow builds the two exact pinned candidates in separate worktrees and starts their **test-only** loopback servers:
- Billing/PocketBase: `ATLAS_BROWSER_FIXTURE=1 go test -run '^TestAtlasReleaseBrowserFixtureServer$' -count=1 -v .` at 127.0.0.1:8190.
- Shared light pollution: `ATLAS_SKYGLOW_FIXTURE_SERVER=1 go test -run '^TestAtlasSkyglowFixtureServer$' -count=1 -v` at 127.0.0.1:8098.
- Run the actual production build (no dev preview masquerading as a signed-in user), then desktop/mobile Chromium: `npm ci && npx playwright test --config playwright.release.config.ts`.

The test fences browser traffic to localhost/fixture only. Actual PB password auth is exercised against disposable users through the API, then the authenticated SDK storage is passed to the built web client; this does not validate a real Clerk widget/OAuth flow. Actual PB journal write/reload and account isolation are tested. Polar checkout return is simulated on a reserved .invalid hostname, not a paid provider transaction. Actual shared Go skyglow route runs against synthetic provider values; weather/city are synthetic fixtures, no claim of live data. Separate provider sandbox observation and real hosted guest readings from prior preview are necessary evidence, not a replacement for this gate.

Native Tonight code uses the same endpoint and model contract. Native tests live in AtlasCoreTests; compile and simulator verification remain required. No live billing or customer test writes, no deployment, no fake access from return marker. No public API token or secret in this branch.
