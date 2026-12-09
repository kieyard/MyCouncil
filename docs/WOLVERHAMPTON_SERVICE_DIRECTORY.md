# City of Wolverhampton — Service Directory

**Status:** initial source-checked service pack.  
**Last checked:** 2026-12-09.  
**Authority:** City of Wolverhampton Council (GSS code `E08000031`).

MyCouncil identifies the authority from the administrative-district GSS code returned for an individual postcode. It does not use outward postcode prefixes as a borough boundary. Postcode coverage is therefore resolved per postcode through Postcodes.io using the official GSS code; `postcodeAreas` is intentionally empty. This avoids claiming that every postcode in a postcode district lies inside the city.

## Supported services

| MyCouncil issue | Official destination | Important qualification |
|---|---|---|
| Pothole or road defect | [Council pothole guidance](https://www.wolverhampton.gov.uk/maintaining-and-managing-our-roads/potholes); [Love Clean Streets](https://www.wolverhampton.gov.uk/contact-us/love-clean-streets-app) | Council says it maintains highway-owned roads, pavements and footways, not private roads. Thresholds guide prioritisation, not whether a smaller defect can be reported. |
| Street light or street furniture fault | [Direct council form](https://www.wolverhampton.gov.uk/parking-and-roads/report-faulty-street-light) | Include location and lamp-column number if known. Immediate serious danger: council out-of-hours number 01902 552999. |
| Missed bin | [Missed-bin reporting](https://www.wolverhampton.gov.uk/waste-and-recycling/report-missed-bin) | Do not report on collection day. Eligible reports must be made within two working days; the form checks presentation and collection conditions. |
| Overhanging vegetation | [Council guidance and form](https://www.wolverhampton.gov.uk/environment-and-climate/trees-hedges-and-grass/report-overhanging-vegetation) | Private-land owner/occupier should usually be approached first unless clear danger; council/public land is a separate case. |
| Fly-tipping and environmental street issues | [Love Clean Streets guidance](https://www.wolverhampton.gov.uk/contact-us/love-clean-streets-app) | The council directs environmental reports including fly-tipping through Love Clean Streets. It is an external reporting service; the council may not own the affected land. |

## Bin collection lookup

Use the council's [bin collection dates finder](https://www.wolverhampton.gov.uk/waste-and-recycling/bin-collection-dates). Residents enter a postcode and select the exact address to view a year-round calendar. Bins should be presented by 6.30am. Garden waste requires a subscription. MyCouncil does not infer or scrape a resident's collection schedule; residents should use the council's property-specific result.

## Postcode resolution and coverage

- Council identity: City of Wolverhampton Council.
- Official administrative-district GSS code: `E08000031`.
- Lookup: Postcodes.io returns `codes.admin_district`; MyCouncil matches that exact code to this pack.
- No outward-code list is published here. Postcode districts can cross local-authority boundaries, so prefixes such as `WV` must not be treated as a Wolverhampton boundary.
- This pack only covers postcodes whose returned administrative-district code is exactly `E08000031`. Postcodes outside that code remain unsupported even if their postal town or outward code says Wolverhampton.

## Responsibility model

A report destination is not proof of asset ownership or service responsibility. Pothole responsibility is qualified by highway ownership; vegetation responsibility depends on whether it grows from private or council/public land; environmental reports can involve landowners or other regulators. The service records store responsibility separately from the reporting route.

## Sources

- [ONS Wolverhampton area profile — E08000031](https://www.ons.gov.uk/explore-local-statistics/areas/E08000031-wolverhampton)
- [ONS Open Geography Portal — postcode and geography lookup products](https://geoportal.statistics.gov.uk/)
- [Postcodes.io API documentation](https://postcodes.io/docs)
- [City of Wolverhampton Council](https://www.wolverhampton.gov.uk/)
- [Love Clean Streets reporting guidance](https://www.wolverhampton.gov.uk/contact-us/love-clean-streets-app)
- [Pothole reporting](https://www.wolverhampton.gov.uk/maintaining-and-managing-our-roads/potholes)
- [Street-light reporting](https://www.wolverhampton.gov.uk/parking-and-roads/report-faulty-street-light)
- [Missed-bin reporting](https://www.wolverhampton.gov.uk/waste-and-recycling/report-missed-bin)
- [Bin collection dates](https://www.wolverhampton.gov.uk/waste-and-recycling/bin-collection-dates)
- [Overhanging vegetation](https://www.wolverhampton.gov.uk/environment-and-climate/trees-hedges-and-grass/report-overhanging-vegetation)
- [Council fly-tipping update, 3 March 2026](https://www.wolverhampton.gov.uk/news/fly-tippers-appear-online-citys-shop-tipper-scheme-goes-digital)
