# Store (new)

`TripStore`: one `@MainActor @Observable` store holding the Journey Timeline nodes, gate, declared sections, archive state, value-of-time rates and alerts, ported from web `apps/web/src/lib/store.tsx`. `addNode`, `updateNode`, `deleteNode` (manual nodes only, kept as a trace). Prices are read through `pricing`, frozen once archived. Derived figures (`tripTotals`, `ledger`, `isCash`, event minutes) live in `Derived.swift` as free functions so they match web and can be tested.

Not built yet; it is step 1 of the build order. Guide [§5.1](../../../../../docs/developers/ios-build-guide.md#51-one-record-one-store--decided-adr-0004), [§6.3](../../../../../docs/developers/ios-build-guide.md#63-derived-figures).
