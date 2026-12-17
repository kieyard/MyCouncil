# MyCouncil — Product Plan

## Vision
Give residents one clear starting point for local council issues: describe the issue, confirm where it is happening, and get guided to the correct official service with a useful report.

MyCouncil is an independent navigation and report-preparation tool, not a council service. It must not imply a report was received until the resident completes the council's submission process.

## Problem
Residents struggle to identify the responsible authority, find the right form/email/portal, understand required information, describe exact locations and track recurring collections or local works.

## Target users and jobs
Primary users are residents who need to report a local issue or find a council service.
1. Help me report a problem to the right organisation.
2. Help me understand which department handles it.
3. Help me describe the issue and exact location.
4. Remind me when to put the right bin out.
5. Help me find roadworks affecting places I care about.

## MVP scope — Walsall
- Mobile-friendly home screen, searchable issue catalogue and category navigation.
- Postcode-based council suggestion with manual override.
- Guided flows for stray/lost/dangerous dogs; fallen or hazardous trees; overgrown vegetation; fly-tipping/street cleanliness; potholes/road faults; street lights; missed bins; and council/private land concerns.
- Location capture through typed address/landmark, optional GPS and map pin where supported.
- Editable report summary and copy action.
- Official council reporting portal hand-off; email draft only when a verified public mailbox is the appropriate route.
- Saved drafts and preferences in browser storage on the resident's device.
- Emergency signposting and clear warnings where sign-in is required.
- Source, verification date and confidence metadata for every route.

## Not in MVP
Automatic portal submission, silent email sending, runtime website scraping, central storage of personal data, unreviewed AI routing, guaranteed live roadworks alerts, push notification scheduling or every council service.

## Primary journey
1. Start with issue search or a plain-language category.
2. Ask only relevant follow-up questions.
3. Capture the issue location separately from the resident's home postcode.
4. Explain the selected authority/service and why it matches.
5. Let the user review and edit the report.
6. Clearly label the hand-off: official council form, portal or email draft.
7. Save drafts locally only when requested.

## Success measures
Measure task completion, time to reach the correct route, route verification coverage, usability-test success and resident confidence. Analytics should be opt-in and must not collect report text, precise location or personal details.

## Privacy and safety
- MyCouncil is not an emergency service. Direct immediate danger to 999; use 101 for appropriate non-emergency police matters.
- Collect only information needed for the selected report.
- Explain that browser-stored data is accessible to anyone using that browser profile/device.
- Provide delete-local-data and, where feasible, export controls.
- Do not put personal data in URLs, analytics, logs or repository fixtures.
- Do not upload photos or report text to third parties in the MVP.
- Mark external links as leaving MyCouncil.
- Never present unverified contact details as confirmed.

## Evolution
After Walsall validation, add neighbouring councils using the same schema, responsibility resolution for two-tier authorities, calendar export for bin reminders, and investigated roadworks data integrations. Add a minimal backend only when a concrete requirement justifies its cost and privacy impact.
