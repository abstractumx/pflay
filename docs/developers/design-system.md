# Design system

The two clients look different on purpose. iOS follows the spec's §4 tokens (dark glass, SF Pro, spring motion). The web app uses a tactical HUD theme the founder chose: total black, sharp corners, mono numbers, "technical, animated with information like a sniper". Both follow the same rules for status, live data and haptics.

## Shared rules (both clients)

- **Status is label + icon, never color alone.** Five states: on time, watch, delayed, critical, info.
- **Live glow is only for data updating in real time,** and only one live element pulses at a time.
- **Numbers use tabular / monospaced digits** so counters don't shift as they tick.
- **Reduce Motion is respected:** repeating animations stop, springs become crossfades, haptics stay.
- **Alerts say what changed, what it means, what to do**, in that order (§1).

## Web: tactical HUD

Tokens live as CSS variables in `apps/web/src/app/globals.css` and are exposed to Tailwind through `@theme inline`. Use the token classes (`bg-inset`, `border-line`, `text-label-2`, `text-live`, `text-watch`, …), never raw colors.

| Class | Use |
| --- | --- |
| `glass` | Hairline panel with corner brackets (`--b` sets bracket color) |
| `live` | Cyan brackets and a scanning line, motion-safe only. Real-time data only |
| `num` | Mono tabular digits |
| `hud-label` | 10.5px mono uppercase, tracked |
| `blink` | Blinking indicator |

- Background `#000` with a faint grid. Dark only.
- Fonts (`next/font/google` in `layout.tsx`): Rajdhani for headings (uppercase, wide tracking), JetBrains Mono for numbers and labels.
- Corners at most `rounded-[2px]`.
- Phase colors: `phaseColor` in `src/lib/journey.ts` gives each rail phase its color on the Journey Timeline; branches stay `--watch` yellow.
- Shell: `AppShell.tsx` (numbered sector sidebar on `md+`, Profile pinned at its bottom, bottom tab bar below, `HudBar` on top) and `SubNav.tsx` (second column on `lg+`, a tab strip below that, for the sectors in its `sectors` config: Trips grouped into Live and Dossier, Services into On trip, Business into Plan, Operate and Company; each row with a live detail from the trip or business store). Sidebar order: 01 Explore, 02 Trips, 03 Insights, 04 Wallet, 05 Services, 06 Business, 07 Development ("Dev" on the phone tab bar), 08 Profile (pinned at the bottom); page header codes follow (e.g. SEC-06 for Business). Development's pieces live in `src/components/dev/` (`parts.tsx`: `Metric`, `TonePill` (icon + label per tone), `Table`, `Section`, `WithBoard`; `DevStatusBar`, `DevWheel`, `DevCalendar`, `DevOpsBoard`, `AgentSphere`) and use the same tokens; the ring's flowing packets (`.devflow-dot`) are off under reduced motion. `AlertTicker.tsx` scrolls live alerts on top of `/trips`.
- Components: `src/components/ui.tsx` (`StatusPill`, `Card`, `SectionLabel`, `PageHeader` with optional sector code like "SEC-01 // Discovery", `SegmentMeter`, `CostMeter`) and `src/components/hud.tsx` (`HudBar`, `ScrambleText`, `Scope` radar, `useNow`). `HudBar` shows the live status cards on every page as icon + value + status icon (from `useLiveCards()` in `lib/live.ts`, the same values as the Command Center), linking to `/trips`; telemetry follows on `2xl`, then SOS. Trip widgets: `PhaseRail.tsx`, `FreeTime.tsx`, `ActionQueue.tsx`, `BusinessPurpose.tsx`, `CompanyPaid.tsx` (per-expense Company / Personal toggle); the operating wheel is `src/components/ops/Wheel.tsx`.
- Incidents carry two pills: kind · severity (Low info, Medium watch, High and Critical critical) and claim state (Resolved shows its disposition in on-time green). Impact uses Safe on-time, Tight watch, Blocked critical. Status changes are shown in tertiary text, never as incidents.
- Maps (Atlas world map, Explore flight preview globe) are server-projected SVG with rounded paths; visited countries are shaded by days.
- Deleted nodes render struck through with their reason; manual nodes carry a "Manual" tag and attachments a paperclip count.
- Icons: data carries string `IconName`s; `src/components/icons.ts` maps them to `lucide-react` components so data stays serializable.

## iOS: §4 tokens

In `apps/ios/PFLAY/DesignSystem/`: `Color.ae*`, `Font.ae*`, `Space`, `Radius`, `Motion`, plus components (`StatusPill`, `.glassCard(live:)`, `SectionLabel`, `CostMeter`).

| Group | Values (spec §4) |
| --- | --- |
| Background | base `#0A0A0B`, elevated `#141416`, inset `#1C1C1E` |
| Accent | `#0A84FF`; live `#64D2FF` (real-time only) |
| Status | onTime green, watch yellow (delay risk ≥ 30%, variance 5–15%), delayed orange (> 15%), critical red, info indigo; carbon mint |
| Type | SF Pro Display / Text; SF Pro Rounded with monospaced digits for numbers (48 / 28 / 17 pt) |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64 pt; screen margin 20 pt (iPhone) |
| Radius | card 24, sheet 32, control 14, chip 10 pt, continuous corners |
| Motion | snappy (0.3 / 0.85), smooth (0.45 / 0.9), bouncy (0.5 / 0.7, booking confirmed only) |

## Haptics (§6)

Haptics are a severity scale. At most three distinct alert haptics, and nothing else reuses them. Never more than one alert haptic within 10 seconds; simultaneous alerts merge into one banner.

| Moment | iOS haptic |
| --- | --- |
| Critical: cancellation, missed connection, gate closing | `.notification(.error)` + 2 heavy impacts 120 ms apart |
| Gate or platform change | `.notification(.warning)` |
| Delay confirmed | `.impact(.medium)` |
| Booking confirmed | `.notification(.success)` |
| Expense added, matrix pin, pull-to-refresh threshold | `.impact(.light)` |
| Card expand, date drag | `.selection` |

iOS: `DesignSystem/Haptics/Haptics.swift`. Web: `src/lib/haptics.ts`, a `navigator.vibrate` stand-in.

Last reviewed: 2026-11-16
