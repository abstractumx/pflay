---
name: pflay-verify-ios
description: Build and check the SwiftUI iPhone app (apps/ios) on the iOS 26.5 simulator, including the hand-written project file's membershipExceptions rule, and take a simulator screenshot. Use before reporting any iOS change as done.
---

# Verify the iOS app

```sh
cd apps/ios
xcodebuild -project PFLAY.xcodeproj -scheme PFLAY -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.5' -derivedDataPath build build
xcrun simctl boot "iPhone 17 Pro"            # if not booted
xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/PFLAY.app
xcrun simctl launch booted app.pflay.ios
xcrun simctl io booted screenshot out.png    # read it and check the screen you changed
```

- Any `.swift` under `apps/ios/PFLAY/` compiles automatically (file-system-synchronized group).
- **Every `README.md` and `.gitkeep` inside `PFLAY/` must be listed in `membershipExceptions`** in
  `PFLAY.xcodeproj/project.pbxproj`, or duplicate resource names break the build. Check this whenever you add one:
  `find apps/ios/PFLAY -name README.md -o -name .gitkeep`.
- Use the design system (`Color.ae*`, `Font.ae*`, `Space`, `Radius`, `Motion`, `.glassCard`), never raw values.
- Respect `accessibilityReduceMotion` in any repeating animation.
- Parity with the web app is tracked in `docs/developers/ios-build-guide.md`: update its checklist.

No test targets exist yet; say so rather than claiming tests passed.
