# MyCouncil — Roadmap

## Phase 0 — Foundation
- [x] Confirm Walsall as pilot.
- [x] Document product plan, system design and privacy boundaries.
- [x] Define council/service data model.
- [x] Create initial Walsall service/source directory.
- [ ] Scaffold Vite + React + TypeScript.
- [ ] Add lint, formatting, type-check and test scripts.
- [ ] Configure GitHub Pages deployment.

## Phase 1 — Walsall reporting MVP
- [ ] Build responsive application shell.
- [ ] Implement issue search and category browsing.
- [ ] Implement postcode/manual council selection and fallback.
- [ ] Add Walsall service JSON and schema validation.
- [ ] Build guided flows for initial issue types.
- [ ] Add typed location and optional geolocation.
- [ ] Add review, copy and official hand-off screens.
- [ ] Add local profile and saved drafts in IndexedDB.
- [ ] Add privacy notice, local-data deletion and emergency signposting.
- [ ] Add routing/report-generation tests.
- [ ] Conduct keyboard, screen-reader and mobile testing.

## Phase 2 — Reminders and local information
- [x] Add user-entered bin collection schedules stored locally in the browser.
- [x] Add recurring .ics calendar export with a reminder the day before collection.
- [ ] Test calendar imports and recurrence behaviour across Apple Calendar, Google Calendar and Outlook.
- [ ] Investigate roadworks feed, licensing and CORS.
- [x] Add locally saved named journeys with typed origin/destination addresses and travel mode.
- [x] Add a one.network hand-off for manual roadworks checks and external route/area alert setup.
- [ ] Connect a reliable roadworks feed and perform route matching for in-app alerts; do not enable until data coverage and privacy are verified.
- [x] Link directly to one.network's live map, as recommended by Walsall Council.
- [ ] Add saved areas and watch list only if data is reliable.

## Phase 3 — Neighbouring councils
- [ ] Choose next authority based on demand and data quality.
- [ ] Add service pack using the same schema.
- [ ] Add responsibility rules for county/district/parish and housing providers.
- [ ] Create repeatable council onboarding and verification checklist.

## Release gates
Do not label a route verified until its official destination has been opened and checked. Do not promise guaranteed notifications without end-to-end tests on supported platforms. Do not launch publicly until privacy, accessibility, emergency messaging and external links have been reviewed.
