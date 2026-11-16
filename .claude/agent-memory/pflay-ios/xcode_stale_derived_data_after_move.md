---
name: xcode-stale-derived-data-after-move
description: After the repo moves folders, the first iOS build warns ~90x "Stale file ... outside of the allowed root paths"; harmless, gone on the next build
metadata:
  type: project
---

When the repo moved from ~/Desktop/coding/masterpolo to ~/Developer/coding/masterpolo (checked 2026-11-16), `apps/ios/build/` (the `-derivedDataPath build` output, gitignored) still held the old `WorkspacePath` in `build/info.plist`. The first build still succeeded but printed 92 "warning: Stale file '/Users/.../Desktop/...' is located outside of the allowed root paths". Xcode re-pointed `WorkspacePath` itself, and an incremental rebuild had 0 stale warnings. The sources and pbxproj hold no absolute paths.

**Why:** Xcode's build database records absolute output paths and will not delete files outside the current root.

**How to apply:** Do not treat these warnings as a broken project after a move. Rebuild once, or delete `apps/ios/build/` if the owner agrees. Only real `error:` lines matter.
