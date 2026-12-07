# Store

`TripStore.swift`: one `@MainActor @Observable` store holding the Journey Timeline nodes, ported from web `apps/web/src/lib/store.tsx`. Injected once in `PFLAYApp` with `.environment(store)`; screens read it with `@Environment(TripStore.self)`.

- `nodes` (the record; the root node `n0` reflects the declared-section review), `gate`, `alerts`, `review`, `archived`, `frozen`, `rates`, `tripType`, `pricing` (frozen once archived), `branches`, `estimate`.
- `addNode(_:origin:)` inserts chronologically (before the first later node, never after the first upcoming one) and records the screen that wrote it as its web route. `updateNode(_:_:)`. `deleteNode(_:reason:)` works only on `manual` nodes: the node stays as a struck-through trace with `deleted`, and an event's people go with it.
- Trip clock: `clockNow()` reads 11:42 Milan when the store is created and runs in real time; `liveWait()` is the airside wait since 09:48. Times come from `Core/Models/Schedule.swift`.
- Live simulation, once, here: five seconds after launch the gate moves B38 → B42, a `.status` node `gate` (an incident only if `gateChangeQualifies`) goes in before `n11`, the boarding node changes to B42, a `.warning` haptic plays and a two-minute alert is raised.

`Derived.swift`: free functions every screen agrees on, same numbers as web: `tripTotals`, `isNight`, `rateFor`, `timeCost`, `isCash`, `isConsumption`, `ledger`, `eventMinutesInGap`, `incidentTotals`, plus `euro()` / `percent()` formatting. Every total skips deleted nodes.

State is in memory: relaunching resets it. Not yet here: full declared sections and pack (Pack slice), freeze at archive (Archive slice), Business view (`lens`, company spend). Guide [§5.1](../../../../../docs/developers/ios-build-guide.md#51-one-record-one-store--decided-adr-0004), [§6.3](../../../../../docs/developers/ios-build-guide.md#63-derived-figures).
