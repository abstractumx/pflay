# Incident log (§5.7)

`IncidentLogView` reads the store: totals from `incidentTotals` priced through `pricing` (cash, time non-cash, awareness, open count), incident nodes newest first including deleted traces, each with kind · severity, impact and state pills, cash and time, payer, and a link to its node on the Journey. Status nodes (harmless gate changes) are listed apart and never counted.

Not yet: the report form, payer and state pickers with a disposition on Resolve, receipts and pack diff, send to insurer, pin to the Emergency line, EU261 entitlement. Same as web: `apps/web/src/app/trips/incidents/`. Guide [§10.4](../../../../../docs/developers/ios-build-guide.md#104-incident-log--57--featuresincidents--partial).
