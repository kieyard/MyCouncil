# MyCouncil

A simpler front door to local council services. The first pilot is Walsall Council, with neighbouring authorities to follow.

## Project status
Discovery and foundation. Product brief, architecture, data model, Walsall source directory and roadmap are documented before implementation.

## Principles
- Guide residents to the right service without requiring knowledge of council departments.
- Prefer official council reporting forms and portals; use email only where a verified public route is appropriate.
- Keep resident profile and report data on-device by default.
- Never claim a report has been sent when the app has only opened a form or email draft.
- Every route needs an official source, verification date and confidence status.
- Mobile-first, accessible and plain English.
- Static-first with no application server or hosted database for the MVP.

## Documentation
- [Product plan](docs/PRODUCT_PLAN.md)
- [System design](docs/SYSTEM_DESIGN.md)
- [Data model](docs/DATA_MODEL.md)
- [Walsall pilot directory](docs/WALSALL_SERVICE_DIRECTORY.md)
- [Roadmap](docs/ROADMAP.md)
- [ADR 0001: static-first architecture](docs/decisions/0001-static-first-architecture.md)

## Proposed stack
Vite, React, TypeScript, versioned JSON council packs, IndexedDB, official council links, user-initiated email drafts and calendar export. GitHub Pages is suitable for a prototype; hosting terms should be reassessed before commercial use.

## Important limitations
Runtime scraping of arbitrary council sites is brittle and commonly blocked by browser CORS restrictions. Use a curated source-backed directory instead. Email drafts require the resident to press Send. Reliable background notifications may need additional infrastructure later.

Keep council data separate from UI code. Never commit resident data, API secrets or personal report content.
