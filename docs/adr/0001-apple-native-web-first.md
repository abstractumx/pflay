# 0001. Apple-only native client; web app first, then iOS

Status: Accepted
Date: 2026-10-04

## Context
Aether's value is felt on travel day: Live Activities, Dynamic Island, Watch haptics, Wallet passes, Apple Pay. Going cross-platform would trade that depth for reach. Separately, the team needs a fast way to iterate on screens and show them to people without TestFlight.

## Decision
The native client is Apple-only (SwiftUI): iPhone first, then Watch, Mac, visionOS and CarPlay (spec §2, §7). Android is reconsidered at V2. A Next.js web app ships first as the fastest place to iterate, demo and later serve users away from their phone; the iOS app follows the same screens.

## Consequences
- Two clients to keep in step; the web app currently leads and iOS must catch up.
- The web app cannot use Live Activities, Wallet or haptics natively; it simulates them (`haptics.ts`).
- Android users are out of reach until V2, a known gap in acquisition.
