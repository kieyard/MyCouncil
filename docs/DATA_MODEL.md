# MyCouncil — Data Model

## Principles
- Council/service records are static, version-controlled data.
- Resident profile, saved places, drafts and reminders are local IndexedDB records.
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
- council_report_hub
- council_service_page (official council service landing page)
- council_form
- portal
- email
- phone
- information

## Local IndexedDB entities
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
