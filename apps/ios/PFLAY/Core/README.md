# Core

Non-UI foundations shared by every feature: models, the trip store, persistence and sync, networking, security, on-device intelligence. Features talk to each other only through `TripStore` and the `Router`.

Today only `Models/` has code. Guide [§5](../../../../docs/developers/ios-build-guide.md#5-app-architecture) to [§7](../../../../docs/developers/ios-build-guide.md#7-persistence-and-sync-cloudkit).
