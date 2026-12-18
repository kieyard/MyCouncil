# ADR 0002: Roadworks data from the Street Manager open data archive

- **Status:** Proposed
- **Date:** 2026-12-17
- **Issue:** #1 (data source); #2 (route matching) builds on this

## Context

MyCouncil should show roadworks on a resident's regular journeys. That needs data with **locations and dates** that a static, client-only site may use and redistribute. ADR 0001 rules out a backend that stores resident data.

Until now the app has embedded LiveRoad's public map, centred on a point. A test page also tried reading LiveRoad pages and script bundles from the browser. LiveRoad has no documented API, so that approach is fragile and may breach its terms.

## Options considered

| Source | Locations and dates | Licence and access | Works without a backend? | Verdict |
|---|---|---|---|---|
| **DfT Street Manager archive**: monthly zips of every permit notification in England | Yes: line, point or polygon in British National Grid, plus proposed and actual start/end, status and traffic management | Public download, no key. Open Government Licence v3.0 (see "Things still to confirm") | **Yes.** A scheduled GitHub Action turns it into static files. | **Chosen** |
| Street Manager live feed (AWS SNS push notifications) | Same data, within minutes | Needs registration, and an always-on HTTPS endpoint to receive and confirm notifications | **No.** It needs a small hosted receiver (e.g. a serverless function) holding public data. | Possible later phase, needs a decision |
| Council open-data feeds | Varies by council | Varies | Sometimes | Not needed: Street Manager already covers every highway authority, including all of ours |
| National Highways feeds | Motorways and trunk roads only | Open | Yes | Not needed: National Highways permits are in Street Manager (2,547 events in the region in November 2026) |
| one.network | Yes | Commercial, no free public API | — | Link out only |
| LiveRoad | Map only; no documented API | Terms unclear for scraping | — | Keep the optional embed and link; stop probing it |

## What was measured

Measured on the archive itself (permit/2026/08–11, read 17 December 2026):

- **Archive layout:** each month (`permit/YYYY/MM.zip`) is about 1 GB and holds about 1 million JSON notifications for all of England. It is published on the 1st of the following month, and permits go back to July 2020. Each notification carries a full snapshot of the permit, so the latest event per work gives its current state.
- **Region coverage:** in November 2026 there were 65,000 permit events in the West Midlands and Staffordshire highway authorities, plus National Highways. All had a location: 60% points, 33% lines, 6% polygons.
- **Freshness is the main limit.** The median time from permit application to the proposed start is **6.7 days**, but it depends a lot on the type of works:

  | Works | Median notice | Applied more than 14 days ahead |
  |---|---|---|
  | Road closure | 30 days | 74% |
  | Lane closure | 13 days | 47% |
  | Multi-way signals | 13 days | 46% |
  | Two-way signals | 8 days | 33% |
  | Some carriageway incursion | 6 days | 22% |
  | Immediate (urgent and emergency) | 0 days | — |

  On the 3rd of a month, the archive includes nearly all **road closures and major works** for the weeks ahead. It misses most minor and all emergency works submitted since the end of the previous month. The gap is largest just before the next archive arrives.
- **How many months to read:** with only the latest month, 6,247 current works are found in the region. With four months, 8,506 are found, because major works are applied for up to roughly three months ahead. The pipeline reads four months.
- **Output size:** about 5.8 MB across 176 tiles of 0.1°. The largest tile (central Birmingham) is about 270 KB before compression. A typical commuter route touches a handful of tiles.

## Decision

1. **Use the Street Manager monthly archive** as MyCouncil's roadworks source.
2. **Process it ahead of time, not in the browser.** `scripts/roadworks/build.py` (standard-library Python) runs in a scheduled GitHub Actions job on the 3rd of each month. It:
   - reads the latest four months;
   - keeps works inside the region box in `scripts/roadworks/config.json` (West Midlands and Staffordshire with a margin);
   - takes each work's latest event and drops cancelled, refused, revoked, closed, completed and ended works;
   - converts locations to WGS84 and writes tiles plus a manifest under `public/data/roadworks/`.
3. **Keep the data off `main`.** The job force-pushes the output to a single-commit `roadworks-data` branch, so main's history does not grow by megabytes each month. Every deploy copies that branch into the site.
4. **Match routes on the device (#2).** The browser loads only the tiles along a saved journey (`src/roadworks.ts`) and matches them locally. No journey, address or location leaves the device for this.
5. **Be honest about freshness in the UI.** Show `dataCompleteUntil` from the manifest, say that recent minor and emergency works may be missing, and keep the one.network and LiveRoad links for live checks.
6. **Retire the roadworks test lab.** `src/RoadworksTest.tsx` is deleted.

## Consequences

- No servers, accounts or keys, and no resident data stored anywhere. Hosting stays free.
- The monthly job downloads about 4 GB from the DfT archive and takes about five minutes.
- Data can be up to about a month behind for short-notice works. The live feed (below) is the only way to close that gap.
- The region box sets coverage. Supporting councils elsewhere means widening it (output grows roughly with area) or building per-region data.

## Possible next phase: near-real-time updates

The live feed would close the freshness gap, but it can't be done without something hosted:
- DfT pushes notifications to an HTTPS endpoint, which must confirm the subscription.
- Registration lasts three days unless confirmed.
- The endpoint would need to be always on, e.g. a free-tier serverless function that stores the public notifications and republishes the same tile format.

It would hold **only public roadworks data**, never resident data, but it is still a hosted component to run and monitor. That is for the project owner to decide. Revisit once route matching (#2) is in use and the monthly gap is shown to matter.

## Licence and terms (checked 17 December 2026)

- **The archive is official open data.** DfT's [Open Data Overview](https://department-for-transport-streetmanager.github.io/street-manager-docs/open-data/) says "Historical open data notifications have been archived" and links to its [Archived open data notifications](https://department-for-transport-streetmanager.github.io/street-manager-docs/archived-notifications) page, which lists files from `opendata.manage-roadworks.service.gov.uk`.
- **Licence:** DfT's dataset listing for the [roadworks service API](https://findtransportdata.dft.gov.uk/dataset/roadworks-service-api-street-manager) gives the licence as "Free UK Open Government Licence (OGL)". The Street Manager documentation is also published under OGL v3.0. The manifest's attribution ("Contains public sector information licensed under the Open Government Licence v3.0.") is the standard OGL wording.
- **Public-facing apps must use open data.** DfT's [third-party framework](https://department-for-transport-streetmanager.github.io/street-manager-docs/assets/files/third_party_framework.pdf) says uses such as "public facing apps or web services" and "journey planning services" must be "via the open data API service". It forbids using Street Manager data on public-facing websites "unless the data has come from the open data API". MyCouncil uses only DfT's published open data, never a council's authorised Street Manager access.
- **The live feed needs registration.** [Find and use roadworks data](https://www.gov.uk/guidance/find-and-use-roadworks-data) says the live feed needs an account (name, organisation, contact email and phone) and "an API end point that you wish to receive data on". This confirms the live option needs a hosted endpoint.
- **To confirm with DfT before public launch:** the framework talks about the "open data API" and does not mention the archive. The archive is published in the same open data section, so it should count, but ask DfT (via the contact link on the Street Manager docs) to confirm that a public site built from the archived notifications is within the terms.
