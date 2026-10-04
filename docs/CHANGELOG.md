# Documentation changelog

Newest first. One line per change: date · area · what changed.

| Date | Area | Change |
| --- | --- | --- |
| 2026-10-04 | Contributors | Added `.github/CONTRIBUTING.md`: access, setup, branch and Pull Request workflow, checks and project rules for outside collaborators; linked from the root README. |
| 2026-10-04 | Investors · whitepaper | Events (§5.16) added to product features and the V1 row; spec now 16 screen sections; traction lists events and history-based insights. One-pager unchanged (headline did not move). |
| 2026-10-04 | Developers · iOS guide | Added `EventInfo`, the `event` node type and Activities category to the Swift model; `.events` route, `Features/Events/` and screen §10.17; Insights from trip history in §10.15; Command Center links grouped Live / Dossier; parity checklist and tests extended. |
| 2026-10-04 | Developers · data model, architecture, design system, README | Documented `event` nodes and `EventInfo`, `manual`/`deleted`/`attachments`/`parentEvent`, `deleteNode`, alerts, `pricing` vs `rates`, `schedule.ts` as the only source of times, `lib/profile.ts`, `phaseColor`, `SubNav` and `AlertTicker`; removed the stale `EventLog` reference. |
| 2026-10-04 | Developers · status | Added `/trips/events` (§5.16) and the Explore Events mode; Journey manual nodes with attachments and delete-with-reason; archive Events summary; open questions on live Maps ETAs and attachment storage. |
| 2026-10-04 | Developers · status | Project is now a git repository, published as a private GitHub repo (`abstractumx/aether`); roadmap step "git init" done. |
| 2026-10-04 | Developers · status, data model, design system | Command Center reordered (status → actions → phase and gap details); action queue added; telemetry feed, vitals strip and duplicate gate/cost readouts removed. |
| 2026-10-04 | Developers · status | Trips split into Live and Dossier in a second nav column (`SubNav`); the Command Center Mission list removed. |
| 2026-10-04 | Developers · status, data model | Insights rebuilt: every figure computed from trip history (`lib/history.ts`) plus the live trip, with scope filters; efficiency formula listed as an open question against spec §5.8. |
| 2026-10-04 | Developers · status | Web sectors reordered: Wallet moved below Profile (Insights SEC-03, Profile SEC-04, Wallet SEC-05). |
| 2026-10-04 | Developers · iOS | Added `developers/ios-build-guide.md`: Xcode targets, capabilities and Info.plist keys, Swift data model ported from web, CloudKit sync proposal, design tokens, every screen, alerts and haptics, Apple services, Live Activity, build order and parity checklist. Linked from `README.md` and `developers/README.md`. |
| 2026-10-04 | Developers · status | Command Center alerts now scroll in a ticker on top of the dashboard and retire when acknowledged or stale. |
| 2026-10-04 | All | Whitepaper created: developer track, investor track, ADRs 0001–0004. State: web and iOS clients on sample data, backend folders only, not yet a git repository. |
