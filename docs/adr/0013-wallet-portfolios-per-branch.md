# 0013. Wallet is a multi-portfolio wallet: Personal plus one portfolio per branch

Status: Accepted
Date: 2026-10-08

## Context
Wallet was a static list of eight sample rows (passes, documents, loyalty) that read no store. A business trip already
spends a branch's budget (§5.17, `TripBusiness`), and every expense is Company or Personal, but Wallet showed none of
it. The owner asked for a wallet split into portfolios, one per branch, holding both credentials and money.

## Decision
- Wallet has eight portfolios: Personal and one per company branch (`lib/wallet.ts`). Each holds credentials (passes,
  documents, loyalty, negotiated rates, company card references) and a read-only money view (the branch's
  live-quarter budget with this trip's spend charged to it, the trip spend charged there, what is still to settle
  through FIN-14 until the trip is archived; Personal shows what the traveller paid themselves).
- Passes are not typed: they come from the Journey Timeline (booked transit and stays that live in Apple Wallet, and
  booked trains). A pass sits in Personal unless it is company spend, then in the branch it is charged to.
- Items can be moved between portfolios. Moving a pass changes its node: to Personal sets `companyPaid: false`; to a
  branch sets `chargeTo` (new optional `JourneyNode.chargeTo`), so its amount moves to that branch's budget.
  `companySpendFor(nodes, business, costCenter)` in `lib/store.tsx` is now the one source of trip spend per cost
  center for every budget figure (Budget, Overview, Branches, the Command Center business card, the nav, the wheel).
  Every move is a Business Journey entry. Nothing moves once the trip is archived.
- Aether holds and moves no money: the money view is derived from the timeline and the budgets. Company cards are
  references (issuer, holder, limit, "in Apple Wallet") with no number, not even the last four digits. Local currency
  amounts use labelled sample rates.
- Personal identity documents (passport, ESTA) and personal loyalty stay in Personal.

## Consequences
- Data residency: the Personal portfolio is personal data (CloudKit private database, §9, ADR 0002). Branch
  portfolios are company data, so where they live is the same open question as the rest of the Business sector.
- Budgets now follow where each expense is charged, not only the trip's tag; untagging the trip still leaves every
  expense personal.
- The iOS app keeps its single-list Wallet until the store is ported.
