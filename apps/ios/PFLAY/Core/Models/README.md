# Models

Today: `Models.swift` (`LiveCard`, `TimelineEvent`, `Incident`, `Expense`, `Message`, `StayRequest`, `AtlasRegion`) and `SampleData.swift`, the single source of data, with times relative to launch. Views read `SampleData` directly.

This predates the web Journey Timeline model. Next: port `JourneyNode` (with `EventInfo`, attachments, deletion), `Branch`, phases, gaps, pack, declarations, rates and alerts with the same field names as web `journey.ts`, so CloudKit records and the OpenAPI contract match on both clients. `SampleData` then only seeds the store. Guide [§6](../../../../../docs/developers/ios-build-guide.md#6-data-model-in-swift).
