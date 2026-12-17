# Atlas web interface — design direction

Updated: 16 December 2026. Supersedes the plate.to reference in ASV-150. The full audit and rationale are in `docs/web-usability-design-overview.md`.

## Product goal

The web app helps an observer answer three questions in order:

1. Should I go outside tonight?
2. What should I look at, and when?
3. Did I show up this week?

The home screen is **Tonight**, not a feed. Planning and habit logging are part of the same loop, not separate destinations.

## Visual language

- **Mood:** a calm midnight-blue observing workspace. Deep navy gradients, a quiet starfield, warm star-gold primary actions, mint habit accents, and soft glass cards.
- **Type:** Oxanium for display headings, IBM Plex Sans for body text, IBM Plex Mono for labels and data. Fonts are bundled locally through `@fontsource`.
- **Shape:** 20–26px card radii, fine light borders, restrained shadows, one clear primary action per card.
- **Colour tokens:** defined in `src/styles/atlas-refresh.css` (`--atlas-bg`, `--atlas-panel`, `--atlas-ink`, `--atlas-muted`, `--atlas-gold`, `--atlas-mint`, `--atlas-azure`).
- **Tone:** direct, warm and honest. Never shame a missed night or a cloudy sky. Clouded-out nights count as showing up.

## Structure

### Desktop (above 900px)

- Fixed left rail, 236px wide, collapsible to 76px and remembered in local storage.
- Rail groups: **Observe** (Tonight, Plan, Journal), **Explore** (Sky Dictionary, Meteor showers, Progress), **Account** (Settings).
- Centred reading column, maximum 1080px, with location and search in the top-right tools row.
- Collections use a wider three-column grid.

### Mobile (900px and below)

- Fixed five-tab bottom bar: **Tonight, Plan, Journal, Sky, You**. Each tab has an icon, a label, a 52px touch target and an active indicator.
- Fixed top bar: Atlas mark, location chip (short city name), search. The location chip opens the location sheet.
- Safe-area padding on the bottom bar and sheets.
- No hamburger menu and no horizontal overflow at 320px and above.

## Tonight home

Order on mobile and desktop:

1. **Tonight hero** — verdict headline, 0–5 score ring, cloud / rain / moon-lit metrics, best dark window with sunset / dark / dawn timeline, next better night, **Plan tonight** and **Log a night**.
2. **Observing habit** — Monday–Sunday strip, two-night weekly goal, active weekly streak, log button, celebration copy.
3. **Gear** — Naked eye, Binoculars, Small scope, Large scope. Targets tune to the selected gear.
4. **One thing to see** — daily focus target with **Add to plan**, **View target details**, **See more tonight**.
5. **More to see tonight** — ranked shortlist with direction, best time, details and add/remove from plan.
6. **Saved targets** — dictionary targets saved for tonight.
7. **More targets and events** — collapsed by default; full list, meteor shower card, sky navigation guide, dark-sky trip suggestions.
8. **Seven-night forecast** and **Photo ideas** — collapsed disclosures inside the hero.

## Habit loop

- Weekly goal: two nights outside, Monday to Sunday.
- A night counts once per local calendar day. Community-hosted entries do not count as personal observing nights.
- Streak: consecutive weeks meeting the goal. An active streak stays alive until the current week is missed; a missed week resets the displayed streak without scolding.
- Quick log: bottom sheet with Great night / Good night / Quick look / Clouded out, optional target and note, one **Save night outside** action. Clouded out counts.
- Habit progress appears on Tonight, Journal and Settings/You.
- Event detail offers **Log this sighting**, pre-filled with that target.

## Planning

- **Plan tonight** sheet lists ranked targets for the current gear, with Add/Saved toggles and a gear switch so users can see what other equipment unlocks.
- **View my plan** opens the Plan page with **Your saved picks** and **All upcoming nights**.
- **I’m going outside** opens the quick log.
- Saved picks stay on the device and sync when signed in.
- Generated targets show “Best around 9:00 PM”, not raw catalogue IDs.

## Data and honesty

- Weather comes from Open-Meteo; moon, darkness and positions from Astronomy Engine; targets from the Atlas sky catalogue.
- Never replace missing weather with invented values or describe a weather-dependent score as measured when the source is unavailable.
- `useTonightPlan` shares one weather and plan snapshot between the hero, plan sheet and shortlist.
- Keep event prose in the detail sheet; the home screen shows structured fields and source images when available.
- Existing astronomical calculations, local storage, synchronization, authentication and event data remain the underlying services. Do not use fixture data in production screens.

## Accessibility

- Minimum 44px touch targets for primary controls; 52px for mobile tabs.
- Visible focus rings on buttons, links, inputs, textareas, selects and summaries.
- Sheets close on Escape and backdrop click; dialogs have accessible names.
- Status messages use `role="status"`; errors use `role="alert"`.
- Motion is limited to short transitions, the score ring, spinner and loading shimmer.

## Implementation boundary

- `src/styles/atlas-refresh.css` loads after `src/index.css` and replaces the old shell, cards, sheets and mobile rules. Legacy component styles remain in `src/index.css` until they are migrated.
- Keep `--atlas-style-revision` in `src/index.css`; `test/style-revision.test.mjs` checks it.
- Secondary interfaces (dictionary details, location search, auth, skills, meteor showers) load in separate chunks where practical.
- The old journal-only design document is preserved at `docs/archive/journal-design-before-asv150.md`.
