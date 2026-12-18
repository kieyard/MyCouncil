# MyCouncil — System Design

## Design goals
1. Deliver a useful Walsall pilot at near-zero recurring cost.
2. Keep resident data on-device by default.
3. Make council/service data auditable and independently maintainable.
4. Avoid runtime scraping of council websites.
5. Make adding neighbouring councils a data task wherever possible.
6. Explain clearly when the app hands off to an external authority system.

## High-level architecture

    Resident browser
      ├── React user interface
      │     ├── issue search and guided report flows
      │     ├── council/service resolver
      │     ├── report preview and hand-off
      │     └── reminders and saved places
      ├── static JSON council/service packs
      ├── localStorage drafts, reminders, journeys and council choice
      ├── optional browser geolocation
      └── official council form / portal / email-client hand-off

The deployed application is static. The MVP does not send resident profile or report content to a MyCouncil server. Browser calls to external public APIs must be checked for CORS, terms, privacy, availability and fallback behaviour.

## Proposed stack
- Build: Vite
- UI: React + TypeScript
- Styling: lightweight token-based CSS or CSS modules
- Persistence: browser localStorage today (all keys prefixed `mycouncil-`); IndexedDB remains an option if data volume grows
- Data: versioned JSON files in the repository, with the supported-council registry in `src/councils.json`
- Validation: `scripts/validate-data.mjs` checks the registry and every pack at build time and in CI
- Tests: Vitest, React Testing Library and Playwright
- Hosting: GitHub Pages for prototype; reassess terms/hosting before commercial launch

## Council resolution
Normalize the entered postcode and query Postcodes.io for its administrative district/unitary authority, county where applicable, ward, parish/community and GSS codes. Treat this as a geography lookup, not definitive service ownership. In English two-tier areas, display district and county authorities separately; in single-tier areas, identify the principal authority. Show lower parish/community information where available. Service routing must use curated, service-specific responsibility mappings and verified official routes; never infer ownership solely from postcode hierarchy. Support curated service packs by council GSS code, listed once in `src/councils.json`. Do not assume a council for a new visitor; restore only a previously confirmed council. If lookup fails, do not block the general journey tools.

## Issue resolution
Search aliases, keywords and category labels against the static catalogue. Use deterministic matching initially. If several services match, ask the resident to clarify rather than silently selecting one. Return official route, required fields, warnings and source metadata.

## Report preparation
Use short conditional questions. Capture the issue location separately from the home postcode. Offer manual address/landmark and optional GPS/map pin. Validate required fields, then generate an editable preview. Never claim submission has happened.

## Handoff priority
1. Official council report form.
2. Official council service portal.
3. Verified public service email via a mailto draft.
4. General council contact page as fallback.

For portal hand-off, preserve a copyable report summary because forms may not accept prefilled values. For email, the resident's mail client opens and the resident presses Send. Long reports and attachments may exceed mailto limits; provide copy/paste fallback.

## Local persistence
localStorage stores the selected council, report drafts (only once the resident types something), saved journeys and collection schedules. Avoid saving exact GPS coordinates unless the user explicitly asks. Provide deletion controls. Browser storage is not encrypted by default and shared-device risks must be explained.

## Data quality
Each route includes stable ID, council ID, issue category, aliases, service label, route type, official destination, ownership/eligibility notes, source URLs, checked date, confidence and status. No route is verified without a current official source. Do not infer email addresses from naming conventions or historic documents.

## External integration constraints
- Postcode lookup: use documented source, review terms/CORS/freshness; manual council selection is fallback.
- Council websites: no runtime scraping; curate official links and verify them.
- Email: user-initiated mailto only; no silent sending.
- Maps/geolocation: permission-based, HTTPS, optional, with an accessible text alternative.
- Journey routes: calculated once per saved journey by FOSSGIS OSRM from the two map positions, stored on the device, and matched to roadworks tiles locally (ADR 0003).
- Reminders: no server sends notifications. Bins and journey roadworks export to .ics files with alarms, and the app checks saved journeys for unseen roadworks when it opens (ADR 0004).
- Bin days: fetched from the council's own lookup in the browser where it allows cross-origin requests (Cannock Chase), otherwise entered by the resident (ADR 0005).
- Offline: `public/sw.js` caches the app shell, council data and roadworks tiles from MyCouncil's own origin only; requests to other sites go straight to the network.
- Roadworks: DfT Street Manager open data archive, processed monthly by a scheduled GitHub Action into static tiles (`public/data/roadworks/`). The browser loads only the tiles along a journey and matches locally (ADR 0002). Data can lag up to a month for short-notice works, so keep one.network and the optional LiveRoad embed as live checks.

## Security and privacy
HTTPS only; no frontend secrets; validate and escape user input; render JSON as text, never HTML; safe external links; no third-party analytics by default; no external LLM processing of reports; low dependency count; no personal data in source control.

## Accessibility
Target WCAG 2.2 AA: semantic landmarks, keyboard access, visible focus, labels and useful validation, sufficient contrast, scalable text, reduced motion, accessible map alternative, large touch targets and plain English.

## Deployment
Build static assets with Vite, configure repository base path, deploy with GitHub Actions from main. Do not launch publicly until privacy, accessibility, emergency signposting and route verification are reviewed.

## Backend decision gate
Consider a backend only for a proven requirement such as reliable push delivery, approved API proxying, scheduled feed caching or moderated community corrections. Document purpose, data collected, retention, security and recurring cost before implementation.
