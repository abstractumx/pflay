# Aether: investor whitepaper

**Command your journey with absolute precision.**

Aether is one iPhone app that books every leg of a trip and then runs it live: status, delays, incidents and cost, to the minute and the euro. It starts by tracking trips booked anywhere, wins the traveler on travel day, and turns that habit into bookings. The product is designed and demonstrable today on web and iPhone with sample data; the MVP (live tracking on iPhone) is the next six months.

> Figures marked **[To validate]** are working assumptions without a linked source yet. They are listed in [What we still need to prove](#what-we-still-need-to-prove).

---

## 1. The problem

A multi-leg trip today is spread across six apps, forty emails and a spreadsheet nobody finishes. Flights are booked on one site, hotels on another, trains on a third.

When something breaks (a delay, a missed connection, a lost bag) travelers:

- **find out late**, often from the gate screen rather than their phone;
- **react under stress**, without knowing what the delay does to the next leg;
- **never learn what it cost them**: the meals, the taxi, the lost working hours, the EU261 compensation they never claimed.

Each existing product owns one stage. Search engines stop at the click. Online travel agencies stop at the booking. Itinerary organizers show status but not impact or cost. No one owns the whole trip.

## 2. The solution

Aether covers the full lifecycle in one place, on one shared trip record:

| Stage | What Aether does |
| --- | --- |
| **Plan** | Search every mode with the full price upfront: fare, bags, seats, fees and carbon |
| **Book** | One search across partners for flights, hotels, trains, cars and events; payment in the partner's own checkout; the booking comes back into the trip and is tracked from then on |
| **Command** | A live Command Center: each booking becomes a status card that shows its impact before it happens; every incident is logged with a time, a source and a cost |
| **Debrief** | A post-trip report: budget vs actual, time, stress, carbon, and what to change next time |

Because every stage writes to the same record, each trip makes the next search smarter. That loop is the product.

## 3. Product

Signature features, all designed and shown in the working prototypes:

- **Command Center.** The trip's live home screen: the next action only ("Go to Gate B42, 9 min walk. Boarding 14:05"), live cards ordered by urgency, and a countdown to the next critical moment. Mirrored in Live Activities and the Dynamic Island.
- **Journey Timeline.** The permanent record of a trip, drawn like a version history: the plan is the trunk, every deviation is a branch with its cost ("Shuttle delay: +40 min, +€47"), and it merges back when the traveler is on plan again. It is the live tracker during the trip and the debrief after.
- **Incident log with cost.** Every delay or lost bag is timestamped, sourced and priced, including the value of the traveler's time, with a prefilled EU261 claim where it applies.
- **Live cost counter.** Estimate vs actual during the trip, from bookings, receipts and Apple Pay.
- **Connections and free time.** Every gap between two fixed points, with a live layover timer and the buffer left after the walk to the gate.
- **Stay Channel.** Direct messaging with the hotel or host, tied to the reservation, with structured requests (late check-out, airport pickup) and automatic "my flight is delayed" messages.
- **Events.** Dinners, meetings, shows and tours between phases, logged on the same timeline: what the traveler paid lands on the cost dashboard, the people met become contacts to follow up, and time spent at an event is not counted as wasted waiting.
- **Services.** Laundry (hotel service, express press or a nearby wash & fold) ordered from the clothes in the pack inventory; where to eat at each phase with a meal log; art bought on the trip (galleries near the hotel, carry or insured shipping, customs and import VAT estimated before buying; payment at the gallery, Aether hosts no listings and holds no money); an adults-only gaming section that checks the legal age, keeps a budget the traveler sets and always shows a help line; and Connect, an opt-in, adults-only way to meet travelers whose trips overlap, off by default, never showing where anyone stays. Every order lands on the same timeline. Art and Connect run on sample data; Connect needs an age-verification and data-protection design before real profiles.
- **Business.** For owners who travel to run a company with branches in several countries: a quarter planner (objectives, key results, operations, visits), branches, assets, vendor contracts with renewal and notice dates, budget against actual per branch, and a Business Journey recording every operation. A business trip spends its branch's budget live, expense by expense, and a planned branch visit opens the booking search with the route and dates filled in. Demo on sample data; market size and willingness to pay **[To validate]**.
- **Pack inventory and archive.** What left home is checked against what came back; a missing bag becomes an insurance-ready export.
- **Emergency line.** One tap to the local emergency number and the traveler's own insurer, airline and consular lines.
- **Travel Atlas.** A lifetime map of every trip, with a shareable "Year in Travel" card.

Design principles: precision without anxiety (every number has a source and a timestamp), signal over noise (cards with nothing new stay quiet), one truth, private by design, calm authority.

## 4. Who it is for

1. **Frequent independent travelers**: consultants, founders, anyone with many trips a year who pays their own way or files expenses. They feel delay cost directly and need a cost report.
2. **Organized leisure travelers** planning multi-leg trips who want control without the chaos.

Market size for these segments: **[To validate]**. We will size it bottom-up from the number of frequent flyers on iPhone in Aether's launch markets (Europe first, where EU261 applies; launch markets **[To validate]**) and their annual trip spend.

## 5. Why now

- **The iPhone became a live travel surface.** Live Activities and the Dynamic Island let an app show a gate change on the lock screen without being opened. Aether is built for this from day one.
- **On-device intelligence** makes it possible to personalize without sending personal travel history to a server.
- **Privacy expectations rose.** Aether stores the traveler's record (timeline, documents, notes, expenses) in their own iCloud, not on Aether's servers: a structural difference from ad- and commission-funded competitors. Only bookings made through Aether are kept server-side, so partner updates reach them; payment never passes through Aether.
- **Passenger rights are under-claimed.** EU261 entitles passengers to compensation for long delays and cancellations; an app that logs the incident with evidence can prefill the claim. Size of unclaimed compensation: **[To validate]**.

## 6. Business model

Aether never sells data and never ranks results by commission. Revenue comes from doing the job:

| Stream | Phase | How |
| --- | --- | --- |
| Booking revenue | V1 (month 6+) | Partner commission or fee on bookings made through Aether; Aether fees shown openly in the trip report |
| Partner lines | V1 | Insurers, assistance desks and card benefit programs plug into the emergency line and archive as named partners |
| Business | V2 (month 12+) | Expense export (Concur, Expensify) and team trips |
| Premium tier | **Open question** | Whether advanced tracking, debrief and Atlas sit behind a subscription is not decided |

Booking ships after tracking on purpose: supplier contracts take months, while email import works on day one. Tracking builds the habit; the habit earns the booking.

## 7. Go-to-market

1. **Wedge: track any trip, booked anywhere.** Forward a confirmation to trips@aether.app or connect a mailbox. Useful before Aether has any inventory.
2. **Win travel day.** Alerts that arrive before the airline's, with the impact explained. Target: 5+ minutes earlier at MVP.
3. **Pull search back in.** Once trusted on travel day, the smart alternatives engine ("arrive within 2 hours, 40% cheaper") brings the next booking into Aether.
4. **Built-in sharing.** "Year in Travel" cards from the Atlas and live arrival times shared with hotels.

## 8. Competition

| | Google Flights | Skyscanner / Kayak | Booking.com | TripIt Pro | **Aether** |
| --- | --- | --- | --- | --- | --- |
| Search | Flights | Metasearch | Stays-first | No | All modes, true total price |
| Booking | Hands off | Mostly redirects | Native | No | Aggregates partners; pays at the partner; booking tracked live in the trip |
| Live tracking | Basic | No / basic | Minimal | Strong | Impact and delay probability |
| Incident log with cost | No | No | No | No | Yes, with EU261 claims |
| Budget vs actual | No | No | No | No | Live, with receipts |
| Post-trip debrief | No | No | No | Travel stats | Full report with recommendations |
| Revenue model | Ads | Ads and commission | Commission | Subscription | Booking, partners; no data sales |

Competitor columns come from general product knowledge, not a fresh audit **[To validate]** before external use.

**Where Aether is weaker, and the answer:**

- *Inventory breadth at launch.* The MVP tracks trips booked anywhere, so it is useful before inventory exists.
- *Brand.* Google Flights is the default start for search. Aether wins on travel day first, then pulls search back.
- *Android.* Apple-only is deliberate for depth and positioning; reconsidered at V2.

## 9. Defensibility

- **The loop.** Each trip's live data and debrief feed the next search and the delay model. Point solutions cannot close it.
- **Trust in a private record.** The traveler's history lives in their own iCloud; switching away means leaving a lifetime Atlas behind.
- **Apple-native depth.** Live Activities, Watch, Wallet, CarPlay and visionOS done properly is hard to match from a cross-platform codebase.
- **Two-sided Stay Channel.** Properties that answer guests in Aether's Host inbox become a network.

## 10. Status and traction

As of 2026-10-07, honestly:

- Full product definition written (17 screen and flow sections, phases, metrics, design system).
- **Working web prototype** of every core screen, including the Journey Timeline, cost, incidents, Stay Channel, events, pack and archive, phase rail, emergency line, insights computed from trip history, Services and the Business sector, on sample data.
- **Working iPhone prototype** of the main screens on sample data.
- **Backend search and booking running** for flights, hotels, trains, cars, events and art, against labelled sandbox partners; adapters for Duffel, Ticketmaster, Uber and Lyft are built but not yet run against the live APIs (no keys or agreements yet); real Amtrak timetables. Payment always happens at the partner.
- An AI agent team (engineering agents and one business agent per company function) works in the repository; it drafts and prepares, and people decide.
- No users, revenue or partner agreements yet.

## 11. Roadmap and milestones

| Phase | Window | Ships | Goal that unlocks the next phase |
| --- | --- | --- | --- |
| **MVP** | months 0–6 | iPhone: email import, Command Center, live alerts, Journey Timeline, incident and cost logging, document vault, Live Activities | **40%** of users open Aether on travel day |
| **V1** | months 6–12 | Flight and hotel booking, true price, smart alternatives, debrief, Stay Channel, events, Atlas, Apple Watch | **15%** of tracked trips include an Aether booking |
| **V2** | months 12–24 | Trains, cars, experiences; delay prediction; Mac, Vision Pro, CarPlay; business features | — |

## 12. How we measure success

**North Star: Commanded Trip Days**, travel days per week on which a user opens the Command Center at least once. It measures both usefulness and habit; booking revenue follows from it.

| Metric | MVP target | V1 target |
| --- | --- | --- |
| Trip activation (≥ 1 trip imported within 7 days) | 50% | 60% |
| Travel-day open rate | 40% | 60% |
| Alert lead time vs airline (median) | ≥ 5 min | ≥ 10 min |
| Critical alert precision | ≥ 95% | ≥ 98% |
| Trip spend captured | 60% | 80% |
| Search-to-book conversion | — | 4% |
| Tracked trips with an Aether booking | — | 15% |
| Users tracking their next trip within 120 days | 45% | 60% |

Guardrails: crash-free sessions ≥ 99.8%, price-shown vs price-charged mismatch < 0.5%, zero privacy incidents, App Store rating ≥ 4.7, NPS ≥ 50 among users with 3+ trips.

## 13. Risks

| Risk | Mitigation |
| --- | --- |
| Live data quality or cost from flight data providers | Multiple sources per card; each card names its source and falls back visibly |
| Supplier and GDS contracts take long | Booking is V1, not MVP; tracking works with zero supplier deals |
| Apple-only limits reach | Deliberate positioning; revisit at V2 |
| Users don't switch from airline apps | MVP goal (40% travel-day opens) is the explicit kill-or-continue test |
| Liability around safety and medical features | Aether stores declarations and routes calls; it never diagnoses, doses or replaces emergency services |
| Platform rules (FinanceKit, CarPlay categories) | Receipts and email remain the primary spend source; CarPlay is V2 |

## 14. Team and ask

- **Founder:** Sebastiano Sidari. **[To complete: background, relevant experience]**
- **Team plan:** **[To complete: first hires — iOS, backend, data partnerships]**
- **Raising:** **[To complete: amount, instrument]** to reach the MVP goal in 6 months.
- **Use of funds:** **[To complete]** — expected to cover the iOS and backend build, flight-data provider costs and the first user cohort.

## What we still need to prove

| Claim | Evidence needed | Owner |
| --- | --- | --- |
| Market size of frequent independent travelers on iPhone | Bottom-up sizing with sources | Founder |
| Unclaimed EU261 compensation | Published estimate with source | Founder |
| Competitor capabilities | Fresh audit of each app | Founder |
| Willingness to pay (booking vs subscription) | User interviews, pricing test | Founder |
| Alert lead time is achievable | Provider latency test vs airline apps | Engineering |

---

Product spec: <https://claude.ai/code/artifact/4d13ae14-6307-4e16-8993-43d4780c52e4> · Developer docs: [../developers/README.md](../developers/README.md)

Last reviewed: 2026-10-07
