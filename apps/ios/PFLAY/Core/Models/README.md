# Models

- `Journey.swift`: the Journey Timeline model, field names and raw values as in web `journey.ts` (`JourneyNode`, `NodeType`, `PhaseID`, `CostCategory`, `AppleLink`, `Origin`, `IncidentInfo` with `defaultSeverity` / `incidentOf`, `EventInfo`, `Branch`, `NewNode`) and the rules `isSafetyIncident`, `isOpenIncident`, `gateChangeQualifies`. Web keeps `time`/`utc` strings; iOS keeps `at` (the instant) plus the place's IANA `timeZone` and formats both at display time.
- `SampleJourney.swift`: the sample trip's nodes and branch, ported node for node from web so both apps show the same trip. It only seeds `TripStore`.
- `Schedule.swift`: committed times of the sample trip (trip day 2026-10-21, now 11:42, security 09:48, boarding 14:05, gate cut-off, gates B38 / B42), ported from web `schedule.ts`.
- `Models.swift` + `SampleData.swift`: what screens not yet ported to the store still read (live cards, Stay Channel, Atlas, Explore fares).

Not ported yet: `TrainInfo` (with rail in Explore), phases, gaps, pack, declarations, alerts as an `AlertCenter`. Guide [§6](../../../../../docs/developers/ios-build-guide.md#6-data-model-in-swift).
