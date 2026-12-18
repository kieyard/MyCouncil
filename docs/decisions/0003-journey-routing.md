# ADR 0003: Journey routes from FOSSGIS OSRM, matched on the device

- **Status:** Proposed
- **Date:** 2026-12-18
- **Issue:** #2

## Context

Saved journeys showed LiveRoad's map centred on the midpoint between start and destination. That misses works on the route away from the midpoint and shows works near the midpoint that aren't on the route. Matching roadworks (ADR 0002) to a journey needs the journey's route line. MyCouncil has no backend and keeps resident data on the device (ADR 0001).

## Options considered

| Router | Modes | Browser use | Key | Notes |
|---|---|---|---|---|
| **FOSSGIS OSRM** (`routing.openstreetmap.de`) | car, bike, foot | Allows browser requests from any website (`Access-Control-Allow-Origin: *`) | None | Run by FOSSGIS e.V. for OpenStreetMap; the servers behind openstreetmap.org's own directions. Fair-use policy. |
| OSRM project demo server | car only | Yes | None | Its usage policy rules out production use. |
| openrouteservice / GraphHopper | many | Yes | **Required** | A key in a static site is public. Free tiers are rate-limited per key, so all residents would share one quota. |
| Routing in the browser | any | — | None | Needs megabytes of road graph downloaded per region: too heavy for a phone. |

## Decision

- **Calculate the route once, when the journey is saved**, from the two selected map positions, using FOSSGIS OSRM. Driving and public transport use the `car` profile (buses mostly use the same main roads); cycling uses `bike`, and walking uses `foot`.
- **Store the route on the device**, with the journey in localStorage. It is simplified to a 5 m tolerance, about 2–3 KB per journey. Viewing roadworks never calls the router again. The route is recalculated only on request or when the journey's start, destination or mode changes.
- **Match on the device** (`src/routeMatching.ts`):
  - load only the roadworks tiles the route passes through;
  - keep works within 25 m of the route line that are active in the chosen period (today, next 7 days, next 30 days);
  - leave out pavement-only works for every mode except walking;
  - list them in the order they are reached.
- **Show a simple route sketch drawn on the device**, with no map tiles, so no third party learns which area the resident is looking at. A basemap (e.g. Leaflet with OpenStreetMap tiles) can be added later if residents need street context.
- **Privacy:** the only thing sent to the router is the start and destination coordinates, once per journey. Addresses and journey names are never sent. This is explained where journeys are saved and before a route is found for an older journey.

## Consequences

- One request per saved journey keeps use well within FOSSGIS's fair-use policy, and no API key is needed.
- The route is the router's suggested route. A resident who takes a different way may not see works on their roads. The UI says so; adding via points would address it later.
- Journeys saved before this change need "Find the route" once. Journeys typed without choosing a suggestion have no map positions and can't be matched.
- If FOSSGIS changes its policy or availability, `src/routing.ts` is the single place to swap the provider.
