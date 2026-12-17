# MyCouncil

A low-cost, client-side-first council services helper. The first pilot is Walsall.

## Current status

The initial React + TypeScript + Vite app is in place. It currently includes:

- Search and category filtering over the Walsall, Sandwell, Wolverhampton, Dudley, Cannock Chase, South Staffordshire, Stafford Borough and Lichfield District service directories
- Postcode-based service-pack selection using the exact administrative-district GSS code returned for each postcode
- Guided report preparation for the starter issue types
- A report preview with copy-to-clipboard
- Local browser draft saving, with a clear-draft control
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

## Hosting

The Vite configuration is prepared for the repository path `/MyCouncil/` on GitHub Pages. The repository is currently private. On GitHub Free, Pages hosting for a private repository may not be available; do not make the repository public without first reviewing the contents and deciding that public source code is acceptable. Once Pages is enabled for this repository, add the deployment job to the GitHub Actions workflow.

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
- [Architecture decision](docs/decisions/0001-static-first-architecture.md)

## Data quality

Council service routes can change. The Walsall pack records source URLs, review dates, and confidence. Check official council pages before relying on a route, especially where sign-in or a specialist form may be required.
