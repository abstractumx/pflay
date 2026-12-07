# Cost dashboard (§5.6)

`CostDashboardView` reads the store: the meter is `tripTotals` over the nodes against the estimate, categories (all nine, as web) and the spend list come from node `amount` / `category`, deleted nodes skipped; each spend row opens its node on the Journey. Time cost (non-cash, `ledger` through `pricing`) and the incident line (`incidentTotals`) are shown apart. Scan receipt writes an expense node with `origin: .cost` (a fixed sample receipt; VisionKit scanning comes later).

Not yet: the Personal / Business view and company spend, real receipt scan, receipts inbox, variance alerts. Same as web: `apps/web/src/app/trips/cost/`. Guide [§10.3](../../../../../docs/developers/ios-build-guide.md#103-cost-dashboard--56--featurescost--partial).
