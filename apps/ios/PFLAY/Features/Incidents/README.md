# Incident log (§5.7)

Today: `IncidentLogView` on `SampleData.incidents`.

Next: the log becomes the timeline's incident nodes (deleted ones skipped), each with structured `IncidentInfo` (kind, severity, payer, impact, claim state, disposition), cash and time totals, receipts and pack diff, send to insurer, pin to the Emergency line, and EU261 entitlement where it applies. Harmless gate changes are `.status` nodes, listed apart. Unresolved incidents block a clean archive. Same as web: `apps/web/src/app/trips/incidents/`. Guide [§10.4](../../../../../docs/developers/ios-build-guide.md#104-incident-log--57--featuresincidents--partial).
