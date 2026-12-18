# MyCouncil — Roadmap

## Phase 0 — Foundation
- [x] Confirm Walsall as pilot.
- [x] Document product plan, system design and privacy boundaries.
- [x] Define council/service data model.
- [x] Create initial Walsall service/source directory.
- [x] Scaffold Vite + React + TypeScript.
- [ ] Add lint, formatting, type-check and test scripts. (Type-check and data validation done; lint, formatting and tests outstanding.)
- [x] Configure GitHub Pages deployment.

## Phase 1 — Walsall reporting MVP
- [x] Build responsive application shell.
- [x] Implement issue search and category browsing.
- [x] Implement postcode-based council lookup with manual Walsall pilot fallback.
- [x] Display principal authority tiers, ward and parish information where returned by postcode data.
- [x] Define a reusable service responsibility model separate from reporting routes.
- [x] Add Walsall service-level responsibility records with verified/conditional status and source links.
- [x] Show the responsible organisation and ownership caveats in each service detail.
- [ ] Add verified service-by-service responsibility mappings for two-tier areas before routing residents to additional councils.
- [x] Add Walsall service JSON and initial curated service routes.
- [x] Build guided service/report flows for the initial issue types.
- [x] Add typed location/details to report drafts.
- [x] Add review, copy and official hand-off options.
- [x] Report by the best route per service: email with a ready-to-send draft, otherwise phone or the council's site with a checklist and no form (issue #5).
- [ ] Check Wolverhampton and South Staffordshire pages by hand for team emails and numbers (their sites refuse automated checks).
- [x] Add locally saved report drafts in browser storage.
- [x] Add privacy information, local-data deletion and emergency signposting.
- [ ] Add automated routing/report-generation tests.
- [ ] Conduct keyboard, screen-reader and mobile accessibility testing.

## Phase 2 — Reminders and local information
- [x] Add user-entered bin collection schedules stored locally in the browser.
- [x] Look up bin days automatically where the council's lookup allows browser requests: Cannock Chase (ADR 0005, issue #4).
- [ ] Ask the other councils to allow cross-origin requests to their bin lookups, or to publish calendar files.
- [ ] Future: bin days for councils whose lookups block browsers. Options are a small stateless relay (e.g. a Cloudflare Worker) or an installed phone app that scrapes on the device; see ADR 0005, "Scraping in the browser".
- [x] Add recurring .ics calendar export with a reminder the day before collection.
- [ ] Test calendar imports and recurrence behaviour across Apple Calendar, Google Calendar and Outlook. (Files are validated against RFC 5545 in tests; Google Calendar is known to drop imported alarms, and the app tells residents.)
- [x] Investigate roadworks feed, licensing and CORS. (Street Manager open data archive, processed monthly into static tiles; see ADR 0002.)
- [x] Add locally saved named journeys with typed origin/destination addresses and travel mode.
- [x] Add a one.network hand-off for manual roadworks checks and external route/area alert setup.
- [x] Connect a reliable roadworks feed and match it to each saved journey's route (ADR 0002, ADR 0003).
- [x] In-app alerts for new works on saved journeys, and a calendar file of works on the route (ADR 0004).
- [x] Installable app with offline support (web manifest and service worker).
- [ ] Background checks for new roadworks while the app is closed (Periodic Background Sync; needs journeys in IndexedDB). See ADR 0004.
- [x] Link directly to one.network's live map, as recommended by Walsall Council.
- [ ] Add saved areas and watch list only if data is reliable.

## Phase 3 — Reliability, feedback and maintenance
- [x] Add a GitHub-hosted bug report template and link from MyCouncil (GitHub sign-in required to submit).
- [ ] Set up a Cloudflare Worker to accept unauthenticated bug reports and create GitHub issues securely; keep GitHub credentials server-side, add spam protection and avoid collecting unnecessary personal data.
- [ ] Add linting, formatting, type-checking and automated build/test checks. (CI now validates data, type-checks and builds on pull requests.)
- [ ] Establish a regular review process for council service links and routing accuracy.

## Phase 4 — Neighbouring councils
- [x] Add Sandwell as the second supported metropolitan borough using the shared service-pack schema.
- [x] Resolve Sandwell postcodes by GSS code E08000028.
- [x] Add initial Sandwell reporting routes and service-level responsibility notes.
- [x] Add Sandwell's own bin-day lookup and separate local reminder storage.
- [ ] Choose the next authority based on demand and data quality.
- [ ] Add verified service-by-service responsibility rules for two-tier areas before enabling them.
- [ ] Create a repeatable council onboarding and verification checklist.

## Release gates
Do not label a route verified until its official destination has been opened and checked. Do not promise guaranteed notifications without end-to-end tests on supported platforms. Do not launch publicly until privacy, accessibility, emergency messaging and external links have been reviewed.
