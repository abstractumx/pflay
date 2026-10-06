# 0007. Hotel search merges partners; stays keep no guest names; protected photos are copied

Status: Accepted
Date: 2026-10-06

Narrows [0006](0006-bookings-stored-server-side.md) for hotel bookings.

## Context
Hotels are sold by booking sites, hotel chains and bed banks, often the same property by several of them under slightly different names, addresses and pins. The product brief asks for one card per property, one hotel page with comparable room offers, a hand-off to the chosen partner's checkout with the stay filled in, and our affiliate fee on the confirmed stay. It also says payment, deposit and guest data stay with the reservation service. Some partners (bed banks in particular) forbid hotlinking their photos and require hosted copies.

## Decision
- **Merge on the server.** `POST /v1/hotels/search` asks every connected hotel partner at once and merges listings into properties (`backend/app/domains/hotels/merge.py`): a shared property code (GIATA) decides; otherwise same street number within 250 m, or within 100 m with closely matching names, never when one name has a distinguishing word the other lacks ("Garden", "Suites"…), never two listings of one partner. A hotel id answers to every member listing, so a page link survives a different set of partners answering. Content comes from the hotel's own chain first, then booking sites, then bed banks. Room offers are grouped by a normalized room type so partners selling the same room appear side by side.
- **The user books a room offer, not a hotel.** Each offer is snapshotted as an `Offer` with `stay` (hotel, room, dates, guests, rooms, nightly price, taxes, meal plan) and goes through the existing checkout: a link to the partner with the stay filled in. Aether never takes a card, holds a room or confirms inventory.
- **No guest names for hotels.** The hotel booking keeps the stay details and guest and room counts; `travellers` stays empty even if a partner's report includes names (`record()` drops them). Other categories keep travellers as ADR 0006 says.
- **Fee as reported.** The affiliate fee follows the rule the cars work set: stored only when the partner reports it (`fee_rate`, `commission`, `commission_status`), never estimated.
- **Hosted photo copies.** A photo marked `copy` by its partner is served from `GET /v1/hotels/photos/{id}`: fetched once from the partner, stored under `MEDIA_DIR`, then served from there. Hotlinkable photos load from the partner directly. Every photo carries its credit.

## Consequences
- One property shows once even when partners word it differently; a wrong merge or a missed one is possible without shared codes, so real adapters should pass GIATA (or equivalent) codes whenever the partner exposes them.
- Hotel bookings hold less personal data than other bookings: no names, only counts.
- The photo store is public content, not personal data, but it needs disk (or object storage in production) and must honour each partner's terms on caching and refresh.
- Only sandbox hotel partners exist today. Each real one (Expedia Rapid, Booking.com Demand API, Hotelbeds…) needs a signed affiliate or distribution agreement and keys.
