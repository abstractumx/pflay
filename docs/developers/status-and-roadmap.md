# Status and roadmap

As of 2026-10-06: both clients demonstrate the product on sample data and the web app is the most complete. The FastAPI backend runs its first slice, search and booking across partners (sandbox partners for every category, Duffel and Ticketmaster adapters ready for keys); Explore, Bookings and Admin use it. The project is a git repository, published as the private GitHub repo `abstractumx/aether`.

## What is built

### Web app (`apps/web`)

| Route | Screen | Spec |
| --- | --- | --- |
| `/trips` | Command Center, top to bottom: flight status (flight number, status, gate, departure and arrival; no trip title or op code) and next-action target (the boarding countdown moved to the HUD bar, next to SOS, on every page: T− board, gate close, departure), live status cards (also shown in the HUD bar on every page, in place of the clock and coordinates), phase rail (detail panel opens on click, or by itself when a phase is blocked), action queue (`components/ActionQueue.tsx`: open to-dos from the trip's gaps, unresolved incidents and unreviewed declared sections, most urgent first), connections and free time. The simulated telemetry feed and the static vitals strip were removed. | §5.1, §5.14, §5.15 |
| `/trips/journey` | Journey Timeline, git-tree view with branches, filters, deep links. Manual nodes from the Now line form (photo/video attachments, in memory only); only manual nodes can be deleted, with a reason, and stay as a struck-through trace outside every total. Incident nodes show kind, severity and claim state; `status` nodes (gate renames) are listed under the node they changed as status history, not incidents | §5.12 |
| `/trips/cost` | Cost dashboard, derived from timeline nodes; receipt scan simulated; incident line (cash already in the totals, time cost shown apart) | §5.6 |
| `/trips/incidents` | Incident log, derived from incident nodes. Totals: cash, time cost (minutes × trip rate, frozen once archived) and their "awareness" sum. Report form (kind, time, place, minutes, cash; severity defaults from kind and impact). Per incident: payer, claim state (Open → Needs document → Claim drafted → With insurer → Resolved), resolve with a disposition (Refunded, Claimed, Absorbed, False alarm), attach receipts and the pack diff, send to insurer (writes a note node), pin to the emergency line (Medical and Theft go there automatically), delete if manual. Status changes are listed apart, not counted | §5.7 |
| `/trips/stay` | Stay Channel: thread, request cards, pinned essentials; staff reply simulated | §5.11 |
| `/trips/events` | Events: what the traveller did between phases (social meeting, cinema, sport, restaurant, show, tour, Custom…). Each is an `event` node; its people become encounter nodes, its cash counts only when you paid, and minutes inside a linked free-time gap leave the time cost. Delete with a reason retires the event and its people. Also reachable from the Events mode in Explore | §5.16 |
| `/trips/pack` | Pack inventory and declared sections (Medical, Kids, Pets, Weapons) | §5.13 |
| `/trips/archive` | Three-step close-out: bag check, rewards check, report (includes Events: count, Activities total, people, open receipts; incident cash, time and open count). A missing bag or medication writes a structured incident. The trip cannot close clean while an incident is unresolved | §5.13, §5.16 |
| `/trips/emergency` | Emergency line: local number, partner lines, nearest jail now and on arrival (sample data, `nearestJails` in `lib/emergency.ts`; never dials in the demo) | §5.14 |
| `/explore` | Live travel aggregator over the backend. A scanner pinned under the HUD bar holds the mode tabs (Flights, Hotels, Trains, Cars, Events) and a search form per mode (flight From / To are airport pickers over every IATA airport, searchable by code, city, name or metro code, so only a listed airport can be searched); each scan asks every partner of that mode and shows which ones answered, how fast, and which are Sandbox. Results: price, schedule, provider, availability, refundability. Every mode has the same filter bar (`explore/Filters.tsx`) right under the search form: sort first, then chip filters (partner, stops, class, operator, service level, provider), then toggles and the max-price range. Flight results keep the globe preview of the top or picked offer (`/api/globe`, any airport worldwide). **Book** hands off to the partner's checkout (payment stays there). **Cars** asks Rent a car or Ride now before searching, and the two never share a list. Ride now is a comparison table (provider, service level Standard / XL / Premium, estimated price range, pickup ETA, trip time; sorted by price, fastest pickup or provider) whose Open button launches the provider with pickup and drop-off filled in. Rent a car shows cards (vehicle class, total and daily price, insurance, mileage, deposit, pickup point, provider) with their own filters. **Trains** uses station boxes only (directory pickers, home and recent stations first, swap, multi-city legs; a station not in the directory can only be requested), lists direct trains then connections with the flight-style gap (minutes, minimum transfer, walk from platforms, safe or tight), and confirms on Aether before redirect with the fare, Aether's fee as its own line, payment options (Apple Pay only if the seller offers it) and pet / luggage rules when pets are declared. `?mode=cars&car=ride` or `?mode=trains` opens a mode directly. **Hotels** has its own search: city or area (a picker over GeoNames cities and named areas such as Brera or Shibuya, `/api/places`), check-in, check-out, guests, rooms; one card per property even when several partners sell it (best price, stars, review score and source, distance from the searched point, every partner with rooms and its from-price); sort by best price, rating, distance or partner; partner and free-cancellation filters; `?mode=hotels` opens it | §5.2, §5.3 |
| `/explore/hotels/[id]` | One hotel for the searched stay (the stay is in the URL, so it survives a reload): photo gallery with each photo's credit, best price and dates, then rooms grouped by room type with every partner's offer side by side (room name as that partner lists it, meal plan, cancellation rule, per night and total, taxes and fees at the property when returned, rooms left), then description, check-in and check-out times, cancellation summary, amenities, house rules, a to-scale location pin with Apple Maps walking directions, and the sources. **Book at <partner>** opens that partner's checkout with hotel, room, dates and guests filled in | §5.2, §5.3 |
| `/explore/return` | Where partners send the traveller back: polls the checkout until the partner confirms (the backend asks the partner's status API, so a lost webhook still lands), shows the confirmation and writes a timeline node. For deep-link partners (Ticketmaster) the traveller enters the confirmation code | §5.3 |
| `/trips/bookings`, `/trips/bookings/[id]` | Bookings dashboard (Dossier): every booking with partner, reference, dates, price and status, refreshed every 30 s. Detail: confirmation data, travellers, cancellation rules, status history, Manage / Cancel links back to the partner. Changed or cancelled bookings also appear in the Command Center action queue | §5.3 |
| `/admin` | Booking tracking across users (not in the traveller nav): filters by status, service and partner; sandbox bookings have buttons that make the sandbox partner change, cancel or refund and send its webhook | — |
| `/insights`, `/insights/atlas` | Insights computed from trip history plus the live trip, with scope filters (year, trip, work/leisure, archived only): money split, cash vs time cost, estimate vs actual per trip, delay cost by cause, buffer used vs idle, claims and rewards, efficiency with its four inputs, repeat patterns, carbon by mode. Travel Atlas: world map of visited countries shaded by days, plus heatmap and region counts, all filtered by year. A banner links to the incident log while incidents are unresolved | §5.7, §5.8, §5.10, §5.12, §5.13 |
| `/profile` | Profile sections 01–07, value of time | §5.9 |
| `/wallet` | Documents and passes | §2 |
| `/services` | Services sector (sixth sidebar entry, under Wallet): index of the services with live figures: Laundry, Food, Gaming | — |
| `/services/laundry` | Laundry: hotel laundry, express press or a nearby wash & fold (sample prices); clothes picked from the pack inventory; each order is an `expense` node, category Services (new cost category), `origin: "/services/laundry"`. Times in `schedule.ts`, prices in `lib/laundry.ts`. No spec section yet | — |
| `/services/food` | Food: where to eat at each phase (lounge, on board, room service, delivery, restaurants nearby; sample places in `lib/food.ts`, times in `schedule.ts`), the current phase marked Now; a logged meal is an `expense` node, category Food (included meals at €0). No spec section yet | — |
| `/services/gaming` | Gaming, adults only: age gate (21+ in New York State), legal ages, venues with Maps, a trip budget and a session log; the net loss is an `expense` node, category Activities, a net win logs €0. Aether takes no bets and links to no operator; the 1-800-GAMBLER help line is always shown. The gate is per visit (not stored). No spec section yet | — |

Web sector order (sidebar and tab bar): Explore, Trips, Insights, Profile, Wallet.

Trips has a second nav column (`components/SubNav.tsx`, `lg+`; a tab strip above the page below that) split into **Live** (Command Center, Incidents, Stay channel, Emergency) and **Dossier** (Journey timeline, Bookings, Cost, Events, Pack, Archive), each row with a live detail from the store. It replaces the Mission list that used to close the Command Center. iOS still reaches these screens through links on `CommandCenterView`.

Shared: one in-memory trip store; every page writes events to the timeline. One live event is simulated (gate change); it is written as a `status` node on the flight (an incident only if the buffer drops under 45 min) and raises an alert in the scrolling ticker on top of `/trips`, which clears when acknowledged (dismiss or "On timeline") or after 2 minutes. Every committed time and ETA comes from `src/lib/schedule.ts`; walk and drive times are labelled sample Apple Maps estimates, and Navigate / free-time actions open Apple Maps directions links.

### iOS app (`apps/ios`)

Five tabs with Command Center, Timeline (linear, pre-§5.12), Cost, Incidents, Stay Channel, Explore, Wallet, Insights, Atlas and Profile. `Features/Booking` and `Features/Debrief` are README placeholders. Every folder now has a README stating what is there today and what comes next, and `Core/Store/` plus `Features/{Journey,Events,Pack,Archive,Emergency}/` exist as README-only placeholders for the screens still to port. Not yet ported from web: shared store, git-tree Journey Timeline with manual nodes and deletion, Events, pack and archive, declared sections, phase rail, connections and free time, alert ticker, emergency line (with nearest jail), structured incidents and status nodes, Insights computed from trip history, Atlas world map and year filter, Explore flight preview minimap, flight status header and HUD live status.

### Backend (`backend`) — search and booking

Python 3.11, FastAPI, SQLAlchemy async + Alembic, httpx. Run with `make install && make dev` in `backend/` (port 8000); `make test` runs 41 tests. SQLite and an in-memory cache by default; Postgres and Redis through `DATABASE_URL` / `REDIS_URL` and `infra/docker/compose.yml`.

| Route | What |
| --- | --- |
| `POST /v1/search` | Fans out to every partner of the mode with a per-partner timeout; merges normalized `Offer`s; reports each partner's status and latency; caches 120 s and snapshots offers for checkout |
| `POST /v1/hotels/search` | Hotels: asks every hotel partner at once by point (city or area, radius 5 km), dates, guests and rooms; merges the same property across partners ([ADR 0007](../adr/0007-hotel-search-merge-and-stay-data.md)); one card per hotel, best price first |
| `GET /v1/hotels/{id}?<query>` | One hotel: merged content (chain first, then booking sites, then bed banks), photos with credits, room offers grouped by room type; snapshots each offer (with its `stay`) for checkout |
| `GET /v1/hotels/photos/{id}` | Aether's hosted copy of a partner photo that may not be hotlinked (fetched once, stored under `MEDIA_DIR`) |
| `POST /v1/checkout` | Creates a checkout session and returns the partner's URL (hosted checkout or deep link). No card data is ever accepted |
| `GET /v1/checkout/{id}` | Session state; asks the partner's status API if no booking is recorded yet |
| `POST /v1/checkout/{id}/confirm`, `/abandon` | Manual confirmation for deep-link partners; cancelled or failed checkouts |
| `GET /v1/bookings`, `/v1/bookings/{id}` | The user's bookings with status history |
| `POST /v1/webhooks/{partner}` | Partner reports a new or changed booking; signature checked, replays ignored |
| `GET /v1/stations?q=`, `/v1/stations/{id}`, `POST /v1/stations/requests` | Station directory for the train boxes: aliases and codes match, the canonical station is returned; a missing station is recorded as a data gap (`/v1/admin/station-requests`), never a free-text trip |
| `POST /v1/admin/bookings/{id}/sandbox-rail` | Sandbox operator feed: report a delay or platform change on a train booking (sent as the seller's webhook) |
| `GET` or `POST /v1/postbacks/{partner}` | Affiliate conversion (rides, rentals): our checkout session as `subid`, the provider's order id, final price, currency, and our fee rate, amount and status **only if the partner reports them** (never computed). Shared token per partner; replays ignored |
| `GET /v1/admin/bookings`, `POST /v1/admin/bookings/{id}/sandbox-status` | Admin tracking (admin token); sandbox status simulation |
| `/sandbox/{partner}/…` | Stand-in checkout, hand-off and manage pages for sandbox partners (names only, no card fields). The rides and rentals hand-off page shows the real provider link with the search filled in, then sends the postback |

A reconcile loop (in-process; arq on Redis later) checks open checkouts older than 2 minutes against the partner and refreshes bookings of partners without webhooks every 30 minutes.

| Category | Partner now | Live when |
| --- | --- | --- |
| Flights | Air sandbox; **Duffel** (offer requests, Duffel Links checkout, order webhooks) | `DUFFEL_TOKEN` + `DUFFEL_WEBHOOK_SECRET` set (test mode works) |
| Hotels | Three sandboxes over one invented catalog, so merging is exercised: **Stays** (booking site, GIATA codes on some listings, reviews, fee reported on confirmation), **Halcyon Hotels** (chain, own brand only, richest content, fee not reported yet), **Bedbank** (renamed listings, pins shifted tens of metres, no reviews, hosted photo copies required, fee reported) | A signed hotel partner (Expedia Rapid, Booking.com Demand API, Hotelbeds…) with its affiliate or distribution agreement and keys; an adapter implements `HotelPartner` in `backend/app/integrations/hotels.py` |
| Trains | **Station directory** (44,081 European stations from Trainline EU, ODbL; 647 Amtrak stations from GTFS). **Amtrak timetable**: real trains for the date from Amtrak GTFS, direct and one change, fares at Amtrak (deep link, the traveller confirms on return). **Rail sandbox** for European pairs: generated trains between real stations, direct first, changes through a major hub, seller-hosted checkout returning ticket, coach, seat, Wallet / PDF, cancel deadline and the referral fee | A rail seller API (Trainline Partner, Rail Europe, carrier APIs) for European fares and tickets; licences for more national station sets (VIA, JR, KTX, IR…) |
| Cars · Ride now | Rides sandbox (Uber, Lyft, Curb fares from a distance model); **Uber** (price and time estimates) and **Lyft** (cost and ETA) adapters. Deep links open the provider with pickup and drop-off coordinates filled in (geocoded with OpenStreetMap Nominatim) | `UBER_SERVER_TOKEN` or `LYFT_CLIENT_ID` + `LYFT_CLIENT_SECRET` (both need partner API access), plus the affiliate program and its postback token |
| Cars · Rent a car | Rentals sandbox (SIXT, Hertz, Avis, Europcar, Enterprise: class, total, insurance, mileage, deposit, pickup point) | A signed rental API (CarTrawler, SIXT partner API…) and affiliate deep-link templates; the sandbox links only open the provider's home page |
| Events | Events sandbox; **Ticketmaster Discovery** (deep link, manual confirmation, status from the event's on-sale state) | `TICKETMASTER_KEY` set |

The Duffel and Ticketmaster adapters are tested on recorded-shape fixtures only, not yet against the live APIs. Bookings are stored server-side with their travellers ([ADR 0006](../adr/0006-bookings-stored-server-side.md)).

### Not built

Trips, live status, incidents and costs API domains; Sign in with Apple; host-web inbox; CI; persistence on the clients; real flight status and weather providers; signed train, car and hotel partners.

## Roadmap

Engineering order agreed with the founder, mapped to the spec's product phases (§2).

```mermaid
flowchart LR
  A[git init ✓] --> B[FastAPI skeleton ◐\ntrips, live_status,\nincidents, costs\nPostgres + Redis in Docker\nOpenAPI in shared/]
  B --> C[Wire web app to API\n+ CloudKit JS]
  C --> D[Wire iOS to API\n+ offline cache]
  D --> E[Email trip import]
  E --> F[Real flight and\nweather providers]
  F --> MVP{{MVP gate:\n40% open Aether\non travel day}}
```

| Product phase | Window | Scope | Exit goal |
| --- | --- | --- | --- |
| **MVP** (iPhone) | months 0–6 | Email/PDF import, Command Center with live flight cards, gate alerts, weather impact, Journey Timeline, incident log, manual expenses and receipt scan, live cost counter, encrypted document vault, offline-first, Live Activities, phase rail, emergency line, connections | 40% of users open Aether on travel day |
| **V1** | months 6–12 | Flight and hotel search and booking (Apple Pay, 3 steps), true price, smart alternatives, budget vs actual, debrief, Stay Channel + Host app, pack inventory and archive, Events, Travel Atlas, Watch | 15% of tracked trips include an Aether booking |
| **V2** | months 12–24 | Trains, cars, experiences; ground transport; delay probability model; HealthKit metrics; Mac, visionOS, CarPlay; expense export and team trips | — |

## Open technical questions

| Question | Context | Blocks |
| --- | --- | --- |
| Which backend domains may persist what, under the iCloud rule? | Domain READMEs predate ADR 0002. Bookings are settled by ADR 0006 (server-side, travellers included); the other domains are still open | Backend models |
| Booking data protection before real partners | ADR 0006 requires encryption at rest, admin access logging, a retention rule and account deletion for bookings | Going live with partners |
| Train, car and hotel partners | No self-serve sandboxes; each needs a signed partner or affiliate agreement and keys | Live results in those modes |
| Rail sellers and station licences | European fares and tickets need a seller API (Trainline Partner, Rail Europe or carriers). The station directory derives from Trainline's ODbL dataset: publishing a derived database publicly obliges releasing it under ODbL with attribution. Amtrak GTFS has no fares or platforms; Amtrak sends no booking callback | Live European fares; public launch |
| Ride and rental affiliate programs | Uber and Lyft price APIs need partner access (new developer access is restricted); SIXT and others pay referral fees through affiliate networks. Each program needs its tracking-link format (our session id as sub-id, see `with_subid` in `integrations/base.py`) and its postback configured to `/v1/postbacks/{partner}`. Deep links cannot carry a scheduled pickup time | Live car prices and fees |
| Nearest-jail data source | Web shows two sample entries (`nearestJails`); real data needs a per-country source, verified with local police | Emergency line |
| Flight data provider and account | Needs the founder's account and API key | Real live status |
| Host-web stack | Property inbox for Stay Channel | V1 Stay Channel |
| How the web app authenticates to both CloudKit JS and the backend | One Sign in with Apple, two consumers | Web wiring |
| Align iOS models with the web Journey Timeline model | iOS uses the earlier linear model | iOS wiring |
| Per-country emergency number table | Some countries split police, ambulance, fire (§5.14) | Emergency line |
| FinanceKit availability for in-trip spend | Region-limited, needs Apple approval (§9) | Automatic expense capture |
| CarPlay app category | Must fit an approved Apple category (§9) | V2 CarPlay |
| Efficiency score formula | Web uses 100 × average of on-time rate, variance within ±10%, pack closed clean, rewards reconciled; the spec (§5.8) names the score but not its inputs | Spec §5.8 wording |
| Live walk and drive ETAs | Web shows sample Maps estimates; real ETAs need MapKit JS (Apple Developer token) on web or `MKDirections` on iOS | Live gate and pickup ETAs |
| Attachment storage | Photos and videos on manual and event nodes are in-memory object URLs; nothing is uploaded | CloudKit wiring (`CKAsset`) |
| Test runner for web and test targets for iOS | None set up | CI |

Last reviewed: 2026-10-06
