# PFLAY, explained

**Command your journey with absolute precision.**

This folder is the plain-language introduction to PFLAY: what it is, why it exists, how it works and where it stands today. It assumes no technical background. When you want more depth, the last section points you to the right document.

---

## In one sentence

PFLAY is one iPhone app that books every leg of a trip and then runs it live, tracking delays, incidents and cost to the minute and the euro.

## The problem

A multi-leg trip today is spread across six apps, forty emails and a spreadsheet nobody finishes. Flights come from one site, hotels from another, trains from a third.

When something breaks (a delay, a missed connection, a lost bag), travellers:

- **find out late**, often from the gate screen rather than their phone;
- **react under stress**, without knowing what the delay does to the next leg;
- **never learn what it cost them**: the meals, the taxi, the lost working hours, the compensation they never claimed.

Each existing product owns one stage. Search engines stop at the click, booking sites stop at the booking, itinerary organisers show status but not impact or cost. Nobody owns the whole trip.

## A trip with PFLAY

You land in New York. Your connection is in 50 minutes. The board says your gate changed; your airline app still shows the old one.

PFLAY already knew. It buzzed your wrist four minutes ago: **"Gate changed. Now B42, 9 minutes' walk. Connection safe."**

Earlier, the shuttle to the airport ran 40 minutes late. PFLAY opened a branch on your Journey Timeline, logged the delay with its source, attached the sandwich you bought while waiting, and closed the branch when you reached the terminal: **+40 minutes, +€47.**

When you get home, your trip report is waiting: what you planned to spend and what you did, every incident and what it cost, and one suggestion that would have saved you a hotel night.

## How it works

PFLAY follows a trip through four stages, and every stage writes to the same record:

| Stage | What PFLAY does |
| --- | --- |
| **Plan** | Search flights, hotels, trains, cars and events with the full price upfront |
| **Book** | Compare partners in one search, then pay in the partner's own checkout; the booking comes back into the trip and is tracked from then on |
| **Command** | A live Command Center shows what is next, what changed and what it means for the next leg; every incident is logged with a time, a source and a cost |
| **Debrief** | A report at the end: budget vs actual, time lost, incidents, and what to change next time |

Because everything lands in one record, each trip makes the next one smarter. That loop is the product.

### The Journey Timeline

The heart of PFLAY is the **Journey Timeline**, the single record of a trip. It is drawn like a family tree of the trip: the plan is the main line, and every deviation (a delay, a gate change, a detour) branches off it with its cost, then merges back once you are on plan again. During the trip it is the live tracker; afterwards it is the debrief. Every screen in the app reads its figures from this one record, so the numbers always agree.

## What is in the app

The web app is organised in sectors; the iPhone prototype has five of them so far as tabs (Explore, Trips, Wallet, Insights, Profile):

| Sector | What you find there |
| --- | --- |
| **Explore** | Search and compare flights, hotels, trains, cars (rent or ride) and events across partners |
| **Trips** | The Command Center and everything about the current trip: Journey Timeline, cost, incidents, messages with the hotel (Stay Channel), events, bookings, packing list, close-out and the emergency line |
| **Insights** | What your trips cost in money and time, delay cost by cause, and the Travel Atlas, a map of everywhere you have been |
| **Wallet** | Boarding passes, documents and loyalty cards, kept in a personal portfolio and one per company branch. It holds no money and no card numbers |
| **Services** | Things you need on the road: laundry, where to eat, art bought on the trip, and two adults-only, opt-in sections (gaming and Connect, meeting travellers whose trips overlap) |
| **Business** | For owners who travel to run a company with branches abroad: quarter planning, branches, assets, contracts, budgets and the company's own operations record. A business trip spends its branch's budget live |
| **Profile** | Your preferences, including what an hour of your time is worth, so delays can be priced |

## What PFLAY promises

- **Your travel record is yours.** Your timeline, documents, notes and expenses live in your own iCloud, not on PFLAY's servers. Only bookings made through PFLAY are kept server-side, so partner updates can reach them.
- **PFLAY never holds your money.** Payment always happens at the partner's checkout. PFLAY never asks for card details.
- **No data sales, no commission-ranked results.** PFLAY's own fee is shown openly, and only as the partner reports it.
- **Every number has a source and a timestamp.** Offers from test partners are labelled Sandbox, never presented as live.
- **Safety features store, they don't advise.** The emergency line connects you to the right numbers; PFLAY never diagnoses, suggests doses or replaces emergency services.

## Who it is for

1. **Frequent independent travellers**: consultants, founders, anyone with many trips a year who pays their own way or files expenses.
2. **Organised leisure travellers** planning multi-leg trips who want control without the chaos.

## Where we are today

As of 2026-10-08, honestly:

- The product is fully specified (17 screen and flow sections, phases, metrics, design system).
- A **working web prototype** covers every core screen on sample data; it is the most complete client.
- A **working iPhone prototype** shows the main screens on sample data.
- A **search and booking backend** runs end to end against labelled sandbox partners. Adapters for real partners (Duffel, Ticketmaster, Uber, Lyft) are built and wait for keys and agreements; real Amtrak timetables are already in.
- A team of AI agents works in the repository: it drafts and prepares, and people decide.
- No users, revenue or partner agreements yet.

## What comes next

| Phase | Window | Ships |
| --- | --- | --- |
| **MVP** | months 0–6 | iPhone app tracking real trips: email import, Command Center, live alerts, Journey Timeline, incident and cost logging, Live Activities |
| **V1** | months 6–12 | Flight and hotel booking, smarter alternatives, debrief, Stay Channel, events, Atlas, Apple Watch |
| **V2** | months 12–24 | Trains, cars, experiences, delay prediction, Mac, Vision Pro, CarPlay, business features |

The MVP has one test of success: **40% of users open PFLAY on travel day.**

## Backing the project

**[To complete: funding goal, rewards tiers, timeline, team photo and story.]**

## Read further

| If you want… | Read |
| --- | --- |
| The pitch on one page, with YC and Kickstarter formats | [../investors/one-pager.md](../investors/one-pager.md) |
| The full case: market, business model, competition, risks | [../investors/whitepaper.md](../investors/whitepaper.md) |
| To run the app or contribute | [../developers/README.md](../developers/README.md) |
| What is built screen by screen, and what is next | [../developers/status-and-roadmap.md](../developers/status-and-roadmap.md) |
| The product spec, the source of truth for what PFLAY does | <https://claude.ai/code/artifact/4d13ae14-6307-4e16-8993-43d4780c52e4> |

Last reviewed: 2026-11-19
