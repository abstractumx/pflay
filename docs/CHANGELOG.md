# Documentation changelog

Newest first. One line per change: date · area · what changed.

| Date | Area | Change |
| --- | --- | --- |
| 2026-10-04 | Developers · status | Project is now a git repository, published as a private GitHub repo (`abstractumx/aether`); roadmap step "git init" done. |
| 2026-10-04 | Developers · status, data model, design system | Command Center reordered (status → actions → phase and gap details); action queue added; telemetry feed, vitals strip and duplicate gate/cost readouts removed. |
| 2026-10-04 | Developers · status | Trips split into Live and Dossier in a second nav column (`SubNav`); the Command Center Mission list removed. |
| 2026-10-04 | Developers · status, data model | Insights rebuilt: every figure computed from trip history (`lib/history.ts`) plus the live trip, with scope filters; efficiency formula listed as an open question against spec §5.8. |
| 2026-10-04 | Developers · status | Web sectors reordered: Wallet moved below Profile (Insights SEC-03, Profile SEC-04, Wallet SEC-05). |
| 2026-10-04 | Developers · iOS | Added `developers/ios-build-guide.md`: Xcode targets, capabilities and Info.plist keys, Swift data model ported from web, CloudKit sync proposal, design tokens, every screen, alerts and haptics, Apple services, Live Activity, build order and parity checklist. Linked from `README.md` and `developers/README.md`. |
| 2026-10-04 | Developers · status | Command Center alerts now scroll in a ticker on top of the dashboard and retire when acknowledged or stale. |
| 2026-10-04 | All | Whitepaper created: developer track, investor track, ADRs 0001–0004. State: web and iOS clients on sample data, backend folders only, not yet a git repository. |
