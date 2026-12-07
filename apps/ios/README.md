# PFLAY for iPhone

SwiftUI client for iOS 18+, built with Xcode against the iOS 26.5 simulator. The project (`PFLAY.xcodeproj`) exists and builds; every screen runs on sample data. The web app (`apps/web`) is ahead and is the reference for behavior.

One `TripStore` (`PFLAY/Core/Store/`) holds the Journey Timeline nodes, ported from the web store with the same sample trip; the git-tree Journey screen, the Command Center's gate, alert and trip cost, the Cost dashboard and the Incident log read it. Explore, Atlas, the Stay Channel and the Command Center's other cards still read `SampleData`; Wallet, Insights and Profile keep their sample values in the view.

Full specification: [ios-build-guide.md](../../docs/developers/ios-build-guide.md). Build and run: [developers/README.md](../../docs/developers/README.md).

| Target | Folder | State |
| --- | --- | --- |
| PFLAY (app) | `PFLAY/` | Five tabs on sample data |
| Widgets + Live Activity | `PFLAYWidgets/` | README only, no target yet |
| Watch | `PFLAYWatch/` | README only, V1 |
| Unit and UI tests | `PFLAYTests/`, `PFLAYUITests/` | README only, no targets yet |

`PFLAY/` is a file-system-synchronized group: any `.swift` file under it compiles with no project edits. Every `README.md` or `.gitkeep` inside `PFLAY/` must be listed in `membershipExceptions` in `project.pbxproj`, or duplicate resource names break the build.

Screenshots of a pushed screen, since there is no UI test target yet (debug builds only):

```sh
xcrun simctl launch booted app.pflay.ios -open journey -focus n4   # also -open cost, -open incidents
```

Several simulator runtimes ship an "iPhone 17 Pro"; boot the iOS 26.5 one by its UDID (`xcrun simctl list devices available`) if `simctl boot "iPhone 17 Pro"` picks another.

Next (guide §16): the rest of the Command Center (phase rail, free time, action queue, Live and Dossier sections), the Cost and Incidents workflows (report form, claim states, receipt scan), Events, Pack and Archive, Emergency line, then tests, CloudKit and the API.
