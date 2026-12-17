# Atlas web app — usability and design overview

Date: 16 December 2026
Scope: signed-in web workspace at `/app/*`, with a mobile-first review at 390×844 and 320×700, plus desktop at 1440×1000.

## 1. What the review found

The old web app was a desktop feed with a mobile layout squeezed into it. It had the right data, but it did not answer the three questions a new or returning observer asks:

1. **Should I go outside tonight?**
2. **What should I look at, and when?**
3. **Did I show up this week?**

Specific problems:

- **The home screen was called “Feed”.** That is a product term, not a user goal. A giant heading, gear chips, one target and a meteor card filled the first mobile screen. Cloud, rain, moon and the best dark window sat below the fold.
- **There was no single next action.** Saving a target, checking the forecast, opening the sky list and logging a night were separate journeys with no shared “plan tonight” path.
- **There was no habit loop.** The journal stored entries, but the app never showed the week, a goal, a streak, or what counts as showing up. A clouded-out night had no value.
- **Mobile navigation hid every destination behind a hamburger.** The menu was labelled with desktop names (“Feed”, “Skills tree”, “Settings”) and did not match the jobs users do on a phone.
- **The visual language was sparse and flat.** Plain grey text, thin rules and repeated legacy CSS blocks made the app feel like an internal tool. It did not look like a sky product or a company that cares about observation.
- **Planning was fragmented.** The plan lived in a calendar view, the plan sheet did not exist, and the gear filter was far from the targets it controlled. A naked-eye user saw only two plan options with no way to see what other gear would unlock.
- **Saved dictionary targets were buried** in an expandable list and used “Feed” wording.
- **Event details did not lead to a habit action.** A user could read about a target but could not log it from the same sheet.

## 2. What changed

### 2.1 A mobile-first Tonight dashboard

The home route is now **Tonight**, built around one question: “What is tonight like, and what should I do?”

Order on mobile:

1. **Tonight hero** — verdict headline, 0–5 score ring, cloud / rain / moon-lit metrics, best dark window with sunset / dark / dawn timeline, next better night, and two primary actions: **Plan tonight** and **Log a night**.
2. **Observing habit** — current week strip, weekly goal, active streak, one-tap log button, and celebration copy.
3. **Gear** — four large touch targets: Naked eye, Binoculars, Small scope, Large scope.
4. **One thing to see** — the daily focus target with **Add to plan**, **View target details**, and **See more tonight**.
5. **More to see tonight** — a short ranked shortlist with direction, best time, details and add/remove from plan.
6. **Saved targets** — dictionary targets saved for tonight, shown on the home screen again.
7. **More targets and events** — collapsed by default; holds the full list, meteor shower card, sky navigation guide and dark-sky trip suggestions.
8. **Seven-night forecast** and **Photo ideas** — collapsed disclosures inside the hero so they do not push the decision below the fold.

Desktop keeps the same content in a centred reading column with a grouped left rail: **Observe** (Tonight, Plan, Journal), **Explore** (Sky Dictionary, Meteor showers, Progress), **Account** (Settings). The rail still collapses and remembers its state.

### 2.2 A real habit loop

- **Week strip:** Monday to Sunday, with today highlighted and completed nights marked.
- **Goal:** two nights outside per week. Progress copy changes from “Start with tonight” to “One more makes it a full week” to “Full week”.
- **Streak:** counts consecutive weeks that meet the goal, with an active streak kept alive until the current week is missed.
- **Clouded out still counts:** the quick log offers Great night, Good night, Quick look, and Clouded out. Showing up is the habit; the weather is not a failure.
- **One-tap logging:** **Log a night** opens a bottom sheet with four rating choices, optional target and note, and a single **Save night outside** button. It writes to the existing journal store and updates the streak immediately.
- **Journal and You:** the habit card appears on Journal and as a stats card on the Settings/You page, so progress is visible outside the home screen.
- **No shame copy:** missed weeks reset the displayed streak without scolding the user.

### 2.3 Planning in one place

- **Plan tonight sheet** lists ranked targets for the current gear with Add/Saved toggles, a gear switch (Naked eye / Binoculars / Small scope / Large scope), **View my plan**, and **I’m going outside** (which opens the quick log).
- **Gear switch inside the plan sheet** lets a naked-eye user see what binoculars or a scope would unlock without leaving the sheet. The choice persists as the global gear preference.
- **Saved picks** stay in the plan on the device and sync when signed in. The plan page is now **Plan** in the navigation, with **Your saved picks** and **All upcoming nights** scopes.
- **Event detail → Log this sighting** opens the quick log pre-filled with that target.
- **Generated targets** show “Best around 9:00 PM” instead of raw catalogue IDs and misleading “Until Dec 17” dates.

### 2.4 Navigation and mobile chrome

- **Bottom tab bar** on screens up to 900px: Tonight, Plan, Journal, Sky, You. Each tab has an icon, a label, a 52px touch target and a clear active state.
- **Top bar** on mobile: Atlas mark, location chip (short city name), and search. The location chip opens the existing location sheet.
- **Desktop rail** uses grouped destinations and a collapse control. The old hamburger menu is gone.
- **Safe areas:** bottom navigation and sheets respect `env(safe-area-inset-bottom)`.
- **No horizontal overflow** at 320, 390, 768, 900, 901, 1024 and 1440px in the browser checks.

### 2.5 Visual system

- **Mood:** midnight-blue gradient shell with a quiet starfield, warm star-gold primary actions, mint habit accents, and soft glass cards.
- **Type:** Oxanium for display headings, IBM Plex Sans for body text, IBM Plex Mono for labels and data. Fonts are bundled locally through `@fontsource`.
- **Cards:** 20–26px radii, fine light borders, restrained shadows, and one clear primary action per card.
- **States:** loading skeletons for the shortlist, explicit empty states, disabled and saved states, focus-visible rings, and reduced-motion-friendly transitions.
- **Legacy CSS:** `src/index.css` remains for existing components; `src/styles/atlas-refresh.css` loads after it and replaces the old shell, cards, sheets and mobile rules.

### 2.6 Shared data and performance

- `useTonightPlan` fetches weather and the tonight plan once per location/night and shares the snapshot between the hero, the plan sheet and the shortlist. Opening the plan sheet no longer fires a second weather request.
- `MeteorShowers` is now a static import because the home screen already imports its feed card, removing an ineffective dynamic import warning from the build.
- Dictionary target details and saved-target blocks stay lazy-loaded through the existing Suspense boundary.

## 3. Flow comparison

| Job | Before | After |
| --- | --- | --- |
| Check tonight | Open Feed, scroll past heading, gear and one target to find conditions | Open Tonight: verdict, score, cloud/rain/moon and dark window are in the first screen |
| Decide what to look at | Read one focus card, open full list, guess from gear chips | Focus card + ranked shortlist + Plan tonight sheet with gear switch |
| Start planning | Save from feed, then find calendar | Plan tonight → Add/Saved → View my plan, or Add to plan on the focus card |
| Log a night | Journal → Add entry → fill title and notes | Log a night → tap rating → optional note → Save night outside |
| Log a specific target | Open event, close it, go to Journal, retype target | Event detail → Log this sighting (pre-filled) |
| See weekly progress | Not available | Habit card on Tonight, Journal and You |
| Move around on mobile | Hamburger → desktop-named menu | Fixed five-tab bottom bar |

## 4. Verification

Checked:

- `npx tsc -b` passes.
- `npm run test:unit` passes: 214 tests, including 8 new habit-summary tests and a saved-target sync rerun test.
- `npm run build` passes.
- Playwright e2e suite passes on all three projects: 27 tests each on `chromium`, `chromium-mobile` and `webkit-iphone` (81 total). WebKit ran headed under Xvfb because WPE headless has no EGL display in this VM. The config allows 90s per test and 15s per expect on WebKit because the astronomical calculations are slow there; WebKit specs reload after a viewport resize because headed WebKit keeps the old media query.
- Cloud browser review at 390×844, 320×700 and 1440×1000:
  - Tonight hero, habit card, gear, focus, shortlist, saved targets, full list.
  - Quick log sheet: save, habit update, journal entry.
  - Plan sheet: gear switch, add/save, plan page.
  - Event detail sheet and pre-filled quick log.
  - Location sheet, Journal, Settings/You, Sky Dictionary, Progress & skills, Meteor showers, Collections.
  - Desktop rail collapse and expand, forecast disclosure, full list disclosure.
  - No console errors and no horizontal overflow at the checked widths.

Not checked:

- Real-device testing (iOS Safari, Android Chrome), screen-reader passes, and slow-network testing.
- Production PocketBase sync and real checkout flows; the browser review and e2e runs used mocked API responses.

## 5. Prioritized follow-ups

### P0 — before calling the redesign done

1. **Add analytics events** for the new habit and planning actions: `quick_log_opened`, `quick_log_saved` (rating only, never note text), `plan_sheet_opened`, `plan_target_toggled`, `plan_gear_changed`, `habit_goal_reached`. Keep journal text out of analytics.
2. **Test with real weather states**: clear night, mixed cloud, rain, no astronomical darkness, and weather unavailable. The hero copy and score ring must stay honest in each state.

### P1 — high-value next steps

3. **Reminders that support the habit.** A single opt-in “good night tonight” notification and a Sunday “one more night this week” nudge would do more for the habit than any screen change. Reuse the existing push/reminder infrastructure.
4. **Onboarding to the habit goal.** Ask for a weekly goal (1, 2 or 3 nights) and preferred observing time during onboarding, then pre-fill the quick log and reminders.
5. **Make the sky map a first-class tab.** The current Sky tab opens the dictionary. A sky map with tonight’s shortlist pinned would answer “where do I look?” better than a list alone.
6. **Collections empty state.** In demo/offline mode the Collections tiles show “0 events”. Show a clear offline/demo explanation or fall back to tonight’s calculated targets instead of a wall of zeroes.
7. **Streak repair and history.** Let users see past weeks, not only the current week, and consider a gentle “check in a past night” path from the habit card. The past check-in sheet already exists behind Journal.

### P2 — polish and scale

8. **Reduce legacy CSS.** `src/index.css` still carries duplicated blocks from earlier iterations. Move the remaining component styles into `atlas-refresh.css` and delete dead rules.
9. **Add `prefers-reduced-motion` handling** for the score ring, spinner, shimmer and sheet transitions.
10. **Shareable night plans.** A “share my plan” link or image for a saved night would help the product feel social without bringing back a public feed.
11. **Performance pass on mobile.** Measure LCP/INP on a mid-range Android device; the starfield, fonts and hero decorations should stay cheap.
12. **Design tokens in one file.** The new tokens live in `atlas-refresh.css`; move them to a shared token file if other surfaces (marketing site, emails) should match.

## 6. Files changed

- `src/App.tsx` — shell, grouped rail, bottom tabs, Tonight home, Journal, Settings/You, plan page, event detail logging.
- `src/components/HomeTonight.tsx` — new home composition.
- `src/components/FeedBriefing.tsx` — hero scorecard, timeline, forecast and photo disclosures.
- `src/components/DailyFocus.tsx` — focus card with Add to plan.
- `src/components/ObservingHabit.tsx` — weekly habit card.
- `src/components/QuickLogSheet.tsx` — one-tap night log.
- `src/components/NightPlanSheet.tsx` — ranked plan sheet with gear switch.
- `src/components/ObjectDictionary.tsx` — plan wording and saved-target labels.
- `src/lib/useTonightPlan.ts` — shared weather/plan snapshot.
- `src/lib/observingHabit.ts` — pure habit summary and streak logic.
- `src/lib/tonightEvents.ts` — target-to-event conversion, merge and shared target-key helper.
- `src/lib/feedEquipment.ts` — shared gear options.
- `src/lib/dictionarySavedTargets.ts` — re-runs a sync pass when a tap lands during a pull.
- `src/styles/atlas-refresh.css` — new visual system and responsive rules.
- `src/main.tsx` — local font and refresh stylesheet imports.
- `test/observing-habit.test.mjs` — 8 habit tests.
- `test/object-dictionary.test.mjs` — saved-target sync rerun regression test.
- `e2e/workspace.spec.ts`, `e2e/dictionary.spec.ts`, `e2e/photo-planner.spec.ts`, `playwright.config.ts` — updated for the new IA, labels and slow WebKit runs.
- `design.md` — updated direction.
