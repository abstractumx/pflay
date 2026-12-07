# pflay-ios — memory index

iOS engineer (engineering). Loaded at the start of every run. One line per memory: `- [Title](file.md) — hook`.
Each memory is its own file in this folder with frontmatter (`name`, `description`, `type`: user | feedback |
project | reference) and, for feedback and project, **Why:** and **How to apply:** lines.

Keep: traps hit in this part of the code and how they were solved, owner preferences, decisions not yet in the docs.
Never: personal data, secrets, company records, runs or figures (those belong on the Business Journey, the Journey
Timeline or in the code). Rules: `agents/CHARTER.md` §5. This folder is committed to the repository.

## Memories

- [Stale derived data after a repo move](xcode_stale_derived_data_after_move.md) — ~90 "Stale file" warnings on the first build after a move; harmless, gone on the next build
- [Three iPhone 17 Pro simulators](simulator_multiple_iphone17pro_runtimes.md) — boot the iOS 26.5 one by UDID; reach pushed screens with the DEBUG `-open` launch argument
- [No-op build hides warnings](xcodebuild_noop_build_hides_warnings.md) — 0 SwiftCompile steps means no warnings shown; clean-build into the scratchpad before quoting them
