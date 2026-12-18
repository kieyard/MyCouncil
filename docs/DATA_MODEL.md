# MyCouncil — Data Model

## Principles
- Council/service records are static, version-controlled data.
- Resident drafts, journeys, reminders and the council choice are local browser (localStorage) records.
- Every public service route has provenance and a review date.
- Never store resident data in the repository.
- Use stable identifiers.

## Council record
Example (illustrative; postcode coverage must come from an authoritative source, not assumptions):

    {
      "id": "walsall",
      "name": "Walsall Council",
      "country": "GB",
      "nation": "England",
      "councilType": "metropolitan_borough",
      "officialWebsite": "https://go.walsall.gov.uk/",
      "postcodeAreas": [],
      "servicePackVersion": "0.1.0",
      "lastReviewed": "2026-12-05"
    }

## Postcode authority resolution

Postcodes.io returns the postcode's administrative district/unitary authority, administrative county where applicable, ward, parish/community and official GSS codes. Store these as a lookup result, not as a claim that one council owns every service.

- A district code beginning `E07` plus a real administrative county identifies the common English two-tier pattern: district/borough plus county council.
- Codes for English unitary authorities, metropolitan districts and London boroughs (E06/E08/E09), and the corresponding Welsh, Scottish and Northern Irish principal authority codes, indicate a single principal authority tier.
- Treat pseudo county values/codes (including `E99999999`) as no separate county authority.
- Keep ward and parish/community as lower local layers; their powers and services vary.
- Match the Walsall service pack using its official district GSS code `E08000030`, not a substring match on the returned name.
- Do not automatically route a service based only on the postcode hierarchy. Each service pack must state its responsible authority and verified official route. If ownership is unclear, show a caution and direct the resident to check.

## Service route record
Example:

    {
      "id": "walsall-stray-dog",
      "councilId": "walsall",
      "title": "Stray, lost or dangerous dog",
      "category": "animals",
      "aliases": ["stray dog", "loose dog", "dangerous dog"],
      "serviceLabel": "Neighbourhood nuisance / dog reporting",
      "route": {
        "type": "council_report_hub",
        "url": "https://go.walsall.gov.uk/report"
      },
      "guidance": "Choose the stray, lost or dangerous dogs option.",
      "requiredInformation": ["location", "dateTime", "description"],
      "sourceUrls": ["https://go.walsall.gov.uk/report"],
      "checkedAt": "2026-12-05",
      "status": "verified",
      "confidence": "high"
    }

This example links to the report hub, not a specific deep-linked form. The interface must explain that the resident needs to select the relevant option.

## Route types
These are the values `scripts/validate-data.mjs` accepts.

- email: a verified public mailbox (`route.emailTo`)
- direct_form: a specific official online form for this issue
- council_report_hub: a general council reporting page where the resident picks the issue
- council_service_page: an official service landing page that leads to the form
- portal: a council online account or portal (sign-in may be needed)
- official_guidance: guidance and contact details only
- phone: telephone only (`route.url` is a `tel:` link, or `route.phone` is set)
- information: information only, such as a link to a live map

## How the app reports each service

The app picks one way to report, in this order (`contactMethod` in `src/reportRoute.ts`):

1. **Email**, when `route.emailTo` is set. The resident fills in a short form; the app opens a ready-to-send email (subject includes the location) in their mail app. Location and description are required. Long reports, which some mail apps cut off, fall back to copy and paste, and there is always a "no email app" copy option.
2. **Phone**, when `route.phone` is set. No form: a large call button and a "Before you call, have ready" checklist.
3. **Council website** for the form and page types. No form, since the resident would have to type it all again on the council's site: a "Before you start, have ready" checklist and a button to the council's page.
4. **Information** for `official_guidance` and `information` without a phone number: links only.

Optional route fields:

    "route": {
      "emailTo": "team@council.gov.uk",
      "phone": { "label": "Street Cleansing", "number": "01543 462621", "hours": "Monday to Friday, 9am to 5pm" },
      "urgent": {
        "when": "If the pothole is unsafe, the council asks you to call rather than use the form.",
        "contacts": [{ "label": "Customer services", "number": "0300 555 2345", "hours": "Monday to Friday, 8.30am to 5pm" }]
      }
    }

- Only record an email address or number that the council's current page gives **for this issue**. A general switchboard is not enough, and addresses must never be guessed from naming patterns.
- `urgent` is shown above everything else, whatever the reporting method.
- `checklist` (on the service) adds service-specific items, such as a vehicle registration for fly-tipping, to the checklist built from `requiredInformation`. Each `requiredInformation` key needs wording in `CHECKLIST_ITEMS` in `src/reportRoute.ts`; the validator rejects unknown keys.

## Reporting route coverage

Checked 18 December 2026 against each council's current pages. "Website" counts services reported through the council's own form or page; "Info" counts guidance-only services, such as police matters and live roadworks maps.

| Council | Services | Email | Phone | Website | Info | With "if dangerous" numbers |
|---|---|---|---|---|---|---|
| Walsall | 11 | Lost or found stray dog, Tree on public land / fallen tree | — | 6 | 3 | 2 |
| Sandwell | 10 | — | Stray dog | 7 | 2 | 1 |
| City of Wolverhampton | 5 | — | — | 5 | 0 | 0 |
| Dudley | 5 | — | — | 5 | 0 | 1 |
| Cannock Chase | 3 | — | Fly-tipping | 2 | 0 | 0 |
| South Staffordshire | 3 | — | — | 3 | 0 | 0 |
| Stafford Borough | 3 | Street cleanliness, litter or overflowing litter bin, Fly-tipping | Missed bin, bag or food waste collection | 0 | 0 | 0 |
| Lichfield District | 3 | — | — | 3 | 0 | 0 |

Not yet checked: Wolverhampton's and South Staffordshire's pages refuse automated requests, so their services keep their website routes until someone checks them by hand. Dudley and Lichfield publish no team email or issue-specific number on the pages checked.

## Bin collection lookups

`binCollection.lookup.type` is one of:

- `external`: a link to the council's own lookup; the resident types their dates in.
- `manual`: no link; the resident types their dates in.
- `api`: MyCouncil fetches the dates in the browser. Needs `provider` (code in `src/binLookup.ts`), `endpoint`, `checkedAt` and `sourceUrls`; `url`, `label` and `instructions` are optional. Only for lookups that allow cross-origin requests (ADR 0005).

    "lookup": {
      "type": "api",
      "provider": "cannock-chase",
      "endpoint": "https://ccdc.opendata.onl/DynamicCall.dll",
      "checkedAt": "2026-12-18",
      "sourceUrls": ["https://ccdc.opendata.onl/CCDC_WasteCollection"]
    }

## Local browser storage entities (planned shape)
ResidentProfile: id, postcode, councilId, optional displayName/email, updatedAt.

SavedPlace: id, label, addressText, optional latitude/longitude (only if explicitly saved), createdAt.

ReportDraft: id, serviceId, councilId, issueLocationText, optional latitude/longitude, answers, summary, createdAt, updatedAt.

Reminder: id, kind (bin_collection or roadworks_watch), label, schedule/event dates, optional location reference, enabled, createdAt.

## Source metadata
Each route source records official URL, page title/description, date checked, status and reviewer note. Historic PDFs or third-party documents may help discovery but should not be sole evidence for a current contact route when a current council page exists.

## Versioning and validation
Each JSON pack has a schema version. Validate at build/test time. Unknown route types or missing source metadata fail validation. Use ISO 8601 dates, normalized aliases and tests for duplicate IDs, invalid URLs and stale review dates.


## Service responsibility model

Every service may include a `responsibility` object, separate from its reporting `route`. The route answers "where can the resident report or get information?"; responsibility answers "which organisation owns, delivers, maintains or enforces this service?"

    {
      "responsibility": {
        "authorityType": "local_authority | county_council | parish_or_town_council | police | highway_authority | landowner_or_housing_provider | shared_or_conditional | other | unknown",
        "authorityName": "Human-readable organisation or qualified owner",
        "status": "verified | conditional | unknown",
        "notes": "Plain-language scope, exceptions and ownership caveats",
        "sourceUrls": ["https://official-source.example"]
      }
    }

- `verified` means the named organisation and scope are supported by a current official source.
- `conditional` means the route is useful but ownership varies by road, asset, landowner, housing provider or scheme; explain the condition.
- `unknown` means do not infer an owner or route; direct the resident to an official general contact point with a clear caveat.
- A service's route and responsibility must not be conflated. A council may accept a report about privately owned land without being responsible for maintaining that land.
- Responsibility is service- and location-specific. Never derive it solely from a postcode's district/county hierarchy.
- Store responsibility provenance separately from route provenance so each can be reviewed independently.
- Display the responsible organisation and any condition in the service detail before the official hand-off.
