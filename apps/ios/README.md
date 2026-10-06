# Aether for iPhone

SwiftUI client for iOS 18+, built with Xcode against the iOS 26.5 simulator. The project (`Aether.xcodeproj`) exists and builds; every screen runs on sample data. The web app (`apps/web`) is ahead and is the reference for behavior.

Full specification: [ios-build-guide.md](../../docs/developers/ios-build-guide.md). Build and run: [developers/README.md](../../docs/developers/README.md).

| Target | Folder | State |
| --- | --- | --- |
| Aether (app) | `Aether/` | Five tabs on sample data |
| Widgets + Live Activity | `AetherWidgets/` | README only, no target yet |
| Watch | `AetherWatch/` | README only, V1 |
| Unit and UI tests | `AetherTests/`, `AetherUITests/` | README only, no targets yet |

`Aether/` is a file-system-synchronized group: any `.swift` file under it compiles with no project edits. Every `README.md` or `.gitkeep` inside `Aether/` must be listed in `membershipExceptions` in `project.pbxproj`, or duplicate resource names break the build.

Next (guide §16): port the web store and models, then the git-tree Journey Timeline, Command Center, Cost and Incidents, Events, Pack and Archive, Emergency line, then tests, CloudKit and the API.
