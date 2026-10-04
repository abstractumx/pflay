# 0002. Personal data in the user's CloudKit private database

Status: Accepted
Date: 2026-10-04

## Context
Earlier plans stored trips in Aether's Postgres. A travel record holds passports, medical declarations, people met and every place the user went. Holding it centrally makes Aether a breach target and contradicts the "private by design" principle (spec §1, §9).

## Decision
Sign in with Apple is the only sign-in. The Journey Timeline, documents, notes, encounters, expenses, pack inventory and declared sections live in the user's CloudKit private database. The backend keeps only what must be server-side: live status feeds, search and booking, the Stay Channel relay and push. The web app reaches iCloud through CloudKit JS.

## Consequences
- Aether's servers never see the timeline, which simplifies privacy compliance and is a selling point.
- Server-side features that need history (debrief generation, insights, atlas, delay models trained on user data) must run on the device or on data the client sends for one request and the server discards.
- Without iCloud, data stays on one device, shown with a banner.
- Several backend domain READMEs written before this decision must be revised.
