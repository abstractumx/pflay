---
name: xcodebuild-noop-build-hides-warnings
description: An up-to-date `-derivedDataPath build` build compiles no Swift and prints no Swift warnings; build clean into a scratch derived-data path to see them
metadata:
  type: project
---

On 2026-12-07 the verify build into `apps/ios/build` succeeded with zero `SwiftCompile` steps, because someone had already built the same sources. It printed only the usual `appintentsmetadataprocessor ... Metadata extraction skipped` warning. Swift warnings are only printed for files that get recompiled, so "no warnings" from that build proved nothing. A second build with `-derivedDataPath <scratchpad>/dd` compiled all the Swift files (38 steps) and showed the real warning count. That scratch build leaves `apps/ios/build/` alone, which the owner has not agreed to wipe.

**Why:** a verify report that says "no new warnings" must cover every file in the change.

**How to apply:** after the normal verify build, `grep -c "SwiftCompile normal"` the log. If it is 0 (or misses changed files), build clean into the session scratchpad before quoting warnings. The AppIntents metadata warning is expected: the app has no AppIntents dependency.
