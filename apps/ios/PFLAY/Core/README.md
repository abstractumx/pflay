# Core

Non-UI foundations shared by every feature: models, the trip store, persistence and sync, networking, security, on-device intelligence. Features talk to each other only through `TripStore` and the `Router`.

Today `Models/` (the Journey Timeline model, the sample trip and its schedule) and `Store/` (`TripStore` and the derived figures) have code; the rest are READMEs. Guide [§5](../../../../docs/developers/ios-build-guide.md#5-app-architecture) to [§7](../../../../docs/developers/ios-build-guide.md#7-persistence-and-sync-cloudkit).
