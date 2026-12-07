# App

Today: `PFLAYApp.swift`, the entry point, which creates the one `TripStore` and injects it with `.environment`, and `RootView`, five tabs (Explore, Trips, Wallet, Insights, Profile) with the iOS 18 `Tab` API and a `.selection` haptic. Opens on Trips. The Trips stack takes `TripRoute` values (`journey(focus:)`, `cost`, `incidents`).

Debug builds only: `DebugLaunch` opens a trip screen at launch for simulator screenshots, since there is no UI test target yet: `xcrun simctl launch booted app.pflay.ios -open journey -focus n4` (also `-open cost`, `-open incidents`).

Next: a `Router` with one path per tab, the launch tab (Trips when a trip is within 24 hours or under way, otherwise Explore, §3) and deep links in `.onOpenURL`. Guide [§5](../../../../docs/developers/ios-build-guide.md#5-app-architecture), [§9](../../../../docs/developers/ios-build-guide.md#9-navigation-launch-and-deep-links).
