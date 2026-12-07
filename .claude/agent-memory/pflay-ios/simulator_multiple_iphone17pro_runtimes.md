---
name: simulator-multiple-iphone17pro-runtimes
description: Three "iPhone 17 Pro" simulators exist (iOS 26.2, 26.4, 26.5); boot and screenshot the 26.5 one by UDID, and use the DEBUG -open launch argument to reach pushed screens
metadata:
  type: project
---

On this Mac (checked 2026-11-19, again 2026-12-07) `xcrun simctl list devices available` shows an "iPhone 17 Pro" under iOS 26.2, 26.4 and 26.5, and the 26.2 one is often the booted one. `xcrun simctl boot "iPhone 17 Pro"` and `booted` can pick the wrong runtime, while `xcodebuild -destination '...OS=26.5'` builds for 26.5. Boot, install, launch and screenshot with the 26.5 device's UDID (5B851F19-9B34-4236-A26C-A8D56A13E287 on both dates; confirm with `simctl list devices available | grep -E "^-- |iPhone 17 Pro \("`).

There is no way for an agent to tap the simulator, so pushed screens are reached with the DEBUG-only launch argument in `App/PFLAYApp.swift` (`DebugLaunch`): `xcrun simctl launch <udid> app.pflay.ios -open journey -focus n4` (also `cost`, `incidents`). Without `-focus` the Journey opens at the header and does not scroll. `-focus n10` lands on the Now line. The store's gate change (status node `gate`, alert banner) arrives 5 s after launch, so it cannot be a `-focus` target. To capture it, run `launch; sleep 9; screenshot` as one background Bash command (a foreground `sleep` is blocked).

**Why:** a screenshot from the wrong runtime, or only of the root tab, does not verify the change.

**How to apply:** every `pflay-verify-ios` run: resolve the UDID first, then screenshot the changed screen through `-open`.
