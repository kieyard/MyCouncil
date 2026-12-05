# Walsall Pilot — Service Directory

**Status:** initial source-backed discovery.  
**Last checked:** 2026-12-05.  
**Authority:** Walsall Council.

This is a starter directory, not confirmation that every individual form has been fully tested. Walsall's central [Report page](https://go.walsall.gov.uk/report) lists issues by topic. Where a deep link has not been verified, direct residents to that hub and tell them which option to choose.

## Official entry points

| Topic | Official route | Notes |
|---|---|---|
| General reporting | [Report a problem](https://go.walsall.gov.uk/report) | Central category directory; some forms require sign-in. |
| MyAccount | [Online services](https://go.walsall.gov.uk/myaccount-online-services) | Online reporting and requests. |
| Bins and waste | [Bins and waste services](https://go.walsall.gov.uk/myaccount-online-services/bins-and-waste) | Missed collections, repairs, replacement bins, bulky waste. |
| Bin dates | [Check collection dates](https://go.walsall.gov.uk/bins/check-your-bin-collection-dates) | Address/postcode checker; bins should be out by 6.30am. |
| Roads and highways | [Roads, pavements, signs and lights](https://go.walsall.gov.uk/myaccount-online-services/roads-pavements-signs-and-lights) | Potholes, road/pavement faults, signs, manholes, lights. |
| Street care | [Street care and cleaning](https://go.walsall.gov.uk/roads-parking-and-travel/street-care-and-cleaning) | Fly-tipping, street cleaning, dog fouling. |
| Roadworks | [Roadworks](https://go.walsall.gov.uk/roads-parking-and-travel/roadworks-and-road-maintenance/roadworks) | Current works map links to one.network. |
| Contact | [Contact Walsall Council](https://go.walsall.gov.uk/contact-walsall-council) | General number 01922 650000. |
| Complaints | [Complaints](https://go.walsall.gov.uk/your-council/comments-compliments-and-complaints/complaints) | For service failure/inadequate response, not first route for a new operational report. |
| Land ownership | [Problems on land we do not manage](https://go.walsall.gov.uk/report/problems-land-we-do-not-manage) | Distinguishes council/private land and housing associations. |

## Initial issue mapping

| MyCouncil issue | Walsall category / route | MVP behaviour |
|---|---|---|
| Stray, lost or dangerous dog | Neighbourhood nuisance → Stray, lost or dangerous dogs | Report hub; prompt the dog option. Ask location, date/time, description and immediate danger. |
| Fallen or hazardous tree | Parks/vegetation → Trees on public land; highways if obstructing road/footpath | Ask land type and obstruction. Route carefully; urgent danger gets emergency guidance. |
| Overgrown vegetation | Parks/vegetation → Overgrown vegetation | Capture location and obstruction/safety impact. |
| Fly-tipping | Rubbish/waste → Fly-tip on public or private land | Ask land ownership if known; distinguish public/private. |
| Dog fouling / street cleanliness | Rubbish/waste / street cleaning | Do not confuse with stray dog reporting. |
| Pothole | Roads/pavements → Potholes | Capture exact location, approximate size and hazard. |
| Road/pavement fault | Roads/pavements → Road or pavement fault | Capture location and issue details. |
| Street light fault | Roads/pavements → Street light or beacon | Use official report hub; verify any specialist destination before linking directly. |
| Missed bin | MyAccount → Bins and waste → Missed collection | Link to service; disclose sign-in requirement where applicable. |
| Council-owned property concern | Depends on asset/tenure | Ask whether council-owned housing, council land/building or housing association property. Never assume all social housing is council-owned. |
| Noise / antisocial behaviour | Neighbourhood nuisance | Ask the user to select relevant category. |
| Dangerous building/structure | Properties and buildings | Link to report hub; show urgent-risk guidance. |

## Walsall-specific findings
1. The report hub lists stray/lost/dangerous dogs, trees on public land, overgrown vegetation, potholes, road/pavement faults, street lighting, missed bins and dangerous structures.
2. Some reporting forms require sign-in; disclose this before hand-off.
3. The bin page provides an address/postcode collection checker and says bins should be presented by 6.30am.
4. The roadworks page points residents to one.network for current works. Do not claim MyCouncil has live roadworks data until a permitted feed is validated.
5. Land guidance distinguishes council land from private land and names housing associations residents may need to contact. Social housing does not automatically mean Walsall Council owns/manages the property.
6. Walsall's complaints guidance says everyday operational issues should normally use the report route first; complaints are for service failure or inadequate response.

## Published contact details
The council contact page lists general customer experience number **01922 650000**. The current bins page lists **CleanAndGreen@walsall.gov.uk** and **01922 653344** for general bins/waste enquiries. These are not substitutes for issue-specific online forms; use the official online route where offered.

Do not infer other email addresses from naming conventions or historic sources.

## Sources
- [Walsall Council — Report](https://go.walsall.gov.uk/report)
- [Walsall Council — MyAccount online services](https://go.walsall.gov.uk/myaccount-online-services)
- [Walsall Council — Bins and waste](https://go.walsall.gov.uk/myaccount-online-services/bins-and-waste)
- [Walsall Council — Bin collection dates](https://go.walsall.gov.uk/bins/check-your-bin-collection-dates)
- [Walsall Council — Roads and highways](https://go.walsall.gov.uk/myaccount-online-services/roads-pavements-signs-and-lights)
- [Walsall Council — Street care](https://go.walsall.gov.uk/roads-parking-and-travel/street-care-and-cleaning)
- [Walsall Council — Roadworks](https://go.walsall.gov.uk/roads-parking-and-travel/roadworks-and-road-maintenance/roadworks)
- [Walsall Council — Contact](https://go.walsall.gov.uk/contact-walsall-council)
- [Walsall Council — Complaints](https://go.walsall.gov.uk/your-council/comments-compliments-and-complaints/complaints)
- [Walsall Council — Land we do not manage](https://go.walsall.gov.uk/report/problems-land-we-do-not-manage)

## Next verification tasks
- Open individual forms and record exact deep links and sign-in requirements.
- Check whether bin collection dates have a supported API or only an interactive checker.
- Confirm tree process for public footpath/highway obstruction versus park tree.
- Confirm current street-light reporting destination.
- Validate postcode-to-authority source and edge cases.
- Recheck before launch and at least quarterly.
