# 0006. Bookings are stored on Aether's server

Status: Accepted
Date: 2026-10-06

Amends [0002](0002-icloud-data-residency.md) for bookings only. (0005 is reserved for the CloudKit sync choice in the iOS guide.)

## Context
Explore books flights, hotels, trains, cars and events at partners: the user pays in the partner's checkout and the partner reports the booking back. That report usually arrives as a webhook, often after the user has closed the tab, and the founder wants every booking visible in an admin view. Neither works if the booking only exists in the user's iCloud: a webhook has no device to write to, and an admin view cannot read private CloudKit databases. The founder chose to keep the full booking server-side, travellers included, over a minimal ledger.

## Decision
The backend stores each booking in Postgres (`bookings`, `booking_events`, `checkout_sessions` in `backend/app/db/models.py`): partner, partner reference, confirmation code, service type, dates, route or property, passenger or guest names, price, status, cancellation rules, manage and cancel links, and the partner's raw payload. Payment never passes through Aether: checkout is a redirect to the partner (hosted checkout or deep link), and no card data is accepted, stored or logged. Everything else in ADR 0002 stands: the Journey Timeline, documents, notes, encounters, expenses, pack and declared sections stay in the user's iCloud. The client writes a timeline node for each booking, as for any other event.

## Consequences
- Bookings survive closed tabs and lost webhooks (the return page and a reconcile job ask the partner's status API).
- Admin tracking works across users.
- Aether now holds personal data (traveller names, itineraries) server-side: it needs encryption at rest, access logging for admin reads, a retention rule and account deletion that removes bookings. These must be in place before real partners go live.
- The privacy positioning changes from "nothing personal on our servers" to "your travel record in your iCloud; bookings kept to track them". The investor documents are updated accordingly.
- Bookings are tied to the dev user header today; Sign in with Apple must replace it before production.
