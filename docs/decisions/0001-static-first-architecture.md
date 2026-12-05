# ADR 0001: Static-first, client-side architecture

- **Status:** Accepted for MVP
- **Date:** 2026-12-05

## Context
The product should be inexpensive, maintainable and privacy-conscious. Searching a service directory, preparing a report, storing a profile and opening an official route can happen in the browser.

## Decision
Build the MVP as a static web application. Ship council/service information as versioned JSON. Store resident profile, drafts and reminders in IndexedDB. Use official council URLs and user-initiated email/calendar hand-offs. Do not introduce a backend or hosted database for the MVP.

## Benefits
- Minimal hosting and operating costs.
- No central store of resident addresses, report descriptions or photographs.
- Simple deployments and reproducible council data updates.
- Core browsing/report preparation works without an account.

## Trade-offs
- Static data can become stale; provenance and review dates are mandatory.
- Browser CORS restrictions limit external API integration.
- No silent email submission.
- Reliable push notifications and scheduled monitoring are out of scope.
- Browser data is tied to a device/profile and is not a cloud backup.

## Revisit when
A specific feature cannot be delivered acceptably with static data/browser capabilities. Any backend proposal must state purpose, data collected, retention, security controls and recurring cost.
