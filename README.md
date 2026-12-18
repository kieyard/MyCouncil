# MyCouncil

A low-cost, client-side-only council services helper: report local issues, keep an eye on roadworks on your regular journeys and remember bin days, without leaving the app and without a MyCouncil backend storing anyone's data.

## Current status

The initial React + TypeScript + Vite app is in place. It currently includes:

- Search and category filtering over the Walsall, Sandwell, Wolverhampton, Dudley, Cannock Chase, South Staffordshire, Stafford Borough and Lichfield District service directories
- Postcode-based service-pack selection using the exact administrative-district GSS code returned for each postcode (no council is assumed until a postcode is checked)
- Reporting by the best route the council offers: a short form that opens a ready-to-send email where the council publishes an address for that issue; otherwise a call button or a link to the council's own form, each with a checklist of what to have ready (see [DATA_MODEL.md](docs/DATA_MODEL.md#reporting-route-coverage) for coverage)
- Local browser draft saving, with per-item and clear-all deletion controls
- Bin collection days: looked up automatically from the council where its lookup allows it (Cannock Chase so far, including bank holiday changes), otherwise entered by the resident; `.ics` calendar export with a reminder the day before
- Saved journeys checked for roadworks along the route itself (Department for Transport open data, matched on the device), with a calendar file of works on the route and a "new roadworks" notice when the app opens
- Installable on a phone's home screen and usable offline (a service worker caches the app and its public data only)
- Direct hand-off links to official council services

MyCouncil does **not** submit reports, represent the council, or send resident information to a MyCouncil server. Residents complete submissions through the official council route.

## Run locally

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
npm run preview
```

Run the unit tests with `npm test`. `npm run build` first runs `npm run check`, which validates every council data file (`npm run validate:data`) and type-checks the app (`npm run typecheck`). CI runs the same checks on every pull request.

## Roadworks data

Roadworks come from the Department for Transport's Street Manager open data archive (Open Government Licence). The **Deploy** workflow rebuilds them on the 3rd of each month: it runs `scripts/roadworks/build.py`, publishes the result to the `roadworks-data` branch and copies it into `public/data/roadworks/` for every deploy. Generated data is not committed to `main`.

To get the data locally, either copy it from the branch:

```bash
git fetch origin roadworks-data
mkdir -p public/data/roadworks && git archive FETCH_HEAD | tar -x -C public/data/roadworks
```

or build it yourself with `npm run roadworks:build` (Python 3.10+; downloads about 4 GB). See [ADR 0002](docs/decisions/0002-roadworks-data-source.md) for the source, its limits and the alternatives considered. Run the pipeline's tests with `python3 -m unittest discover -s scripts/roadworks`.

## Adding a council

1. Add the council to `src/councils.json` with its ONS GSS administrative-district code.
2. Add `public/data/councils/<id>.json` using the same `id` and `gssCode`.
3. Run `npm run validate:data` and fix any errors.
4. Add a `docs/<COUNCIL>_SERVICE_DIRECTORY.md` page recording the sources checked.

## Hosting

The Vite configuration is prepared for the repository path `/MyCouncil/` on GitHub Pages. `.github/workflows/deploy.yml` builds and deploys every push to `main`; `.github/workflows/ci.yml` runs the checks on pull requests and other branches.

## Project documentation

- [Product plan](docs/PRODUCT_PLAN.md)
- [System design](docs/SYSTEM_DESIGN.md)
- [Data model](docs/DATA_MODEL.md)
- [Walsall service directory](docs/WALSALL_SERVICE_DIRECTORY.md)
- [Sandwell service directory](docs/SANDWELL_SERVICE_DIRECTORY.md)
- [Wolverhampton service directory](docs/WOLVERHAMPTON_SERVICE_DIRECTORY.md)
- [Dudley service directory](docs/DUDLEY_SERVICE_DIRECTORY.md)
- [Cannock Chase service directory](docs/CANNOCK_CHASE_SERVICE_DIRECTORY.md)
- [South Staffordshire service directory](docs/SOUTH_STAFFORDSHIRE_SERVICE_DIRECTORY.md)
- [Stafford Borough service directory](docs/STAFFORD_BOROUGH_SERVICE_DIRECTORY.md)
- [Lichfield District service directory](docs/LICHFIELD_SERVICE_DIRECTORY.md)
- [Roadmap](docs/ROADMAP.md)
- [ADR 0001: Static-first architecture](docs/decisions/0001-static-first-architecture.md)
- [ADR 0002: Roadworks data source](docs/decisions/0002-roadworks-data-source.md)
- [ADR 0003: Journey routing and route matching](docs/decisions/0003-journey-routing.md)

## Data quality

Council service routes can change. Every pack records source URLs, review dates and confidence, and `npm run validate:data` warns when a route has not been checked for over 180 days. Check official council pages before relying on a route, especially where sign-in or a specialist form may be required.
