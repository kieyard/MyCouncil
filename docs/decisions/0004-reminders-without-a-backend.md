# ADR 0004: Reminders through calendar files, an in-app check and an installable app

- **Status:** Proposed
- **Date:** 2026-12-18
- **Issue:** #3

## Context

Residents want to be told about bin days and about new roadworks on their saved journeys. MyCouncil has no backend and keeps resident data on the device (ADR 0001). Roadworks data is refreshed monthly as static tiles (ADR 0002) and matched to routes on the device (ADR 0003).

## Options considered

| Option | Works when the app is closed | Needs a server | Support |
|---|---|---|---|
| **Calendar file (.ics) with alarms** | Yes: the calendar app reminds | No | Apple Calendar and Outlook keep the alarms. Google Calendar imports the events but drops the alarms. |
| **In-app check on opening** | No | No | All browsers |
| Web Push | Yes | **Yes**: something has to send the push, and it must hold each resident's subscription | All modern browsers; on iPhone only once the app is added to the home screen |
| Periodic Background Sync | Sometimes: the browser chooses when to run it, if at all | No | Chrome and Edge only, and only once installed |
| Notification Triggers (scheduled local notifications) | — | No | Abandoned by Chrome; not available |

## Decision

- **Bins:** a calendar file of repeating all-day events with an alarm at 9am the day before (`src/calendar.ts`). It follows RFC 5545: CRLF line endings, lines folded at 75 octets, exclusive all-day end dates, and stable event IDs so a re-import can update events in apps that support it.
- **Roadworks on a saved journey:**
  - a calendar file of the works on the route, one event per works with an alarm at 9am the day before it starts;
  - when the app opens, it matches each journey against the roadworks for the next 14 days and lists works the resident has not yet seen. Viewing a journey's roadworks marks them as seen. The IDs of seen works are kept with the journey on the device, capped at 500.
- **Installable app:** a web manifest and a service worker (`public/sw.js`) so MyCouncil can be added to the home screen and keeps working offline or with poor signal. The service worker caches only MyCouncil's own files (the app, council data and roadworks tiles). It never handles requests to other sites and never stores what the resident typed.
- **Guidance in the app** on importing calendar files on iPhone, Android and Outlook, including the Google Calendar alarm gap, and on adding MyCouncil to the home screen.

## Not now

- **Web Push** would need a server holding subscriptions: against ADR 0001.
- **Periodic Background Sync** could check for new roadworks while the installed app is closed, on Chrome and Edge. It needs journeys in IndexedDB, because a service worker cannot read localStorage. Worth revisiting once the in-app check has been used for a while.

## Consequences

- Residents get bin reminders on any device with a calendar app, and roadworks reminders for works already planned when they download the file. Works arranged later are picked up by the in-app check, or by downloading the file again after the monthly data update.
- Google Calendar users have to set a default notification on the imported calendar themselves. The app says so.
- Changing `public/sw.js` changes what browsers cache. Bump its `VERSION` when the caching rules change so old caches are removed.
