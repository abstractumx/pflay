# App

Today: `AetherApp.swift`, the entry point, and `RootView`, five tabs (Explore, Trips, Wallet, Insights, Profile) with the iOS 18 `Tab` API and a `.selection` haptic. Opens on Trips.

Next: inject one `TripStore` and a `Router` with `.environment`, compute the launch tab (Trips when a trip is within 24 hours or under way, otherwise Explore, §3) and parse deep links in `.onOpenURL`. Guide [§5](../../../../docs/developers/ios-build-guide.md#5-app-architecture), [§9](../../../../docs/developers/ios-build-guide.md#9-navigation-launch-and-deep-links).
