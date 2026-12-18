# ADR 0005: Bin days from the council's own lookup, where a browser can call it

- **Status:** Proposed
- **Date:** 2026-12-18
- **Issue:** #4

## Context

Residents had to look up their bin days on the council's site and type them into MyCouncil. The aim is to see bin days without leaving the app. MyCouncil has no backend (ADR 0001), so a lookup has to run in the resident's browser. That only works where the council's lookup:

- is an API (structured data), not a web page to scrape, which the system design rules out; and
- allows requests from other websites (CORS), because the browser blocks the answer otherwise.

## What each council offers

Checked 18 December 2026. "Browser can call it" means the lookup returned an `Access-Control-Allow-Origin` header that allows GitHub Pages.

| Council | How its lookup works | Browser can call it | In MyCouncil |
|---|---|---|---|
| **Cannock Chase** | "Bin Collection Dates" service at `ccdc.opendata.onl`, run for the council by Interact Computer Services: postcode → addresses with UPRNs → about a month of dates (XML), with bank holiday changes applied | **Yes** (`Access-Control-Allow-Origin: *`) | **Automatic lookup** |
| Walsall | Web pages at `cag.walsall.gov.uk` (address → bins → dates) | No: web pages, and automated requests are refused (403) | Link and manual entry |
| Sandwell | Council forms platform (`my.sandwell.gov.uk/apibroker`), needs a signed-in form session | No: refused (403), no CORS | Link and manual entry |
| Dudley | Same forms platform as Sandwell (`my.dudley.gov.uk/apibroker`) | No: refused (403), no CORS | Link and manual entry |
| Wolverhampton | Website form that returns page fragments | No: web pages, and the site refuses automated requests | Link and manual entry |
| Lichfield | Web page per address (`lichfielddc.gov.uk/homepage/6/bin-collection-dates?uprn=…`) | No: web page, no CORS header | Manual entry |
| Stafford | Web page per address | No: web page | Manual entry |
| South Staffordshire | Web page per address (`sstaffs.gov.uk/where-i-live?objectId=…`) | No: web page, and the site refuses automated requests | Manual entry |

Calendar files: none of the eight offers a per-address calendar subscription (.ics) that we found. Cannock Chase publishes PDF calendars per round, which are less precise than its lookup.

Bank holidays: Cannock Chase's lookup returns the changed dates directly (for example, Saturday 19 December 2026 in place of Monday 21 December). The other councils publish changes as web pages or news items.

How the lookups were found: the open-source [UKBinCollectionData](https://github.com/robbrad/UKBinCollectionData) project documents how each council's lookup works. Each one was then checked directly for CORS.

## Decision

- **Cannock Chase gets an automatic lookup** (`src/binLookup.ts`). The resident enters a postcode, picks their address, and MyCouncil fetches the dates.
  - Each bin becomes a repeating schedule anchored on its normal collection day (weekly or fortnightly, from the council's schedule code). The council's exact dates are kept alongside it.
  - Dates that differ from the pattern, such as holiday changes, are shown on the bin's card. They also go into the calendar file as `EXDATE` (no collection on the usual day) and `RDATE` (the day it moved to), so imported reminders follow the change.
  - The postcode and the chosen address's UPRN are saved on the device. Dates are refreshed quietly when the app opens if they are more than 7 days old, and on request with **Check for changes**.
  - If the lookup fails, the saved dates are kept and the resident is told; manual entry is always available.
- **Every other council keeps manual entry** with a link to its own lookup, unchanged.
- In the data model, `binCollection.lookup.type` gains `api`, with a `provider` naming the code in `src/binLookup.ts`, plus the `endpoint`, `checkedAt` and `sourceUrls`. The validator rejects providers with no code.

## Risks

- **The council's contractor could change or close the service, or stop allowing other websites.** The app then shows the saved dates and the manual form. The provider code is small and covered by tests against a real response.
- **We could not confirm the council's own pages link to this service.** The council's bin-day page sits behind a bot check. The service is titled "Cannock Chase Council - Bin Collection Dates" and returns data from the council's waste system, so it is treated as official, but this is worth confirming with the council.
- **Privacy:** the postcode and address go to the council's service, as they would on the council's own site. The app says so next to the lookup. Nothing is sent to MyCouncil.

## Scraping in the browser

Reading the councils' bin pages from the browser and scraping them there was also tested (18 December 2026). A script on a page served from `kieyard.github.io` could read Cannock Chase's service but was blocked by the browser for Lichfield, Stafford and Walsall, because their pages send no `Access-Control-Allow-Origin` header. Wolverhampton, South Staffordshire, Sandwell and Dudley also refuse automated requests outright. Browser-side scraping is therefore not possible for these councils, whatever the scraping code does.

Ways round it, for a future decision:

1. **A small relay** (for example a Cloudflare Worker that stores nothing) fetches the council page and returns it with a cross-origin header. Cheap, but it is a server, and residents' postcodes and addresses would pass through it. Public CORS proxies do the same but put residents' data through a third party and are unreliable.
2. **An installed phone app** (for example the site wrapped with Capacitor) is not bound by the browser's cross-origin rule, so it could scrape on the resident's own device. Needs app store releases.
3. **Ask councils** to allow cross-origin requests on their bin lookups or publish per-address calendar files.

## Next steps

- Ask the other councils whether their lookups could allow cross-origin requests, or publish per-address calendar files. Either would let them use the same approach.
- Revisit if a council publishes collection rounds as open data, which could be built into static files like the roadworks tiles (ADR 0002).
