# iOS build guide

This guide is the full specification for building PFLAY's iPhone app in Xcode, from an empty project to the MVP. It turns the product spec (the Claude Doc linked in [../README.md](../README.md), cited as §n) into Xcode targets, capabilities, Swift types, screens and a build order. The web app (`apps/web`) is the reference implementation: where this guide says "same as web", port the behavior from the named file.

**Where things stand (2026-10-07).** `apps/ios` builds and runs with five tabs on sample data. It has the early screen set and a linear timeline. It does not yet have the shared trip store, the git-tree Journey Timeline, pack and archive, declared sections, phase rail, connections and free time, the emergency line or the alert lifecycle, nor the web app's newer sectors: Explore over the backend with Bookings, Services (Laundry, Food, Art, Gaming 21+, Connect 18+) and Business. [§16](#16-build-order) lists the order to close that gap.

**Labels used here.** **Decided** means an ADR, the spec or the existing code fixes it. **Proposed** means this guide recommends it and it needs the founder's agreement (and an ADR where the docs rules require one) before it ships.

## Contents

1. [Prerequisites](#1-prerequisites)
2. [Project and targets](#2-project-and-targets)
3. [Capabilities, entitlements and Info.plist](#3-capabilities-entitlements-and-infoplist)
4. [Source layout](#4-source-layout)
5. [App architecture](#5-app-architecture)
6. [Data model in Swift](#6-data-model-in-swift)
7. [Persistence and sync (CloudKit)](#7-persistence-and-sync-cloudkit)
8. [Design system](#8-design-system)
9. [Navigation, launch and deep links](#9-navigation-launch-and-deep-links)
10. [Screens](#10-screens)
11. [Alerts and haptics](#11-alerts-and-haptics)
12. [Apple services](#12-apple-services)
13. [Widgets, Live Activities and Watch](#13-widgets-live-activities-and-watch)
14. [Backend access, offline and security](#14-backend-access-offline-and-security)
15. [Accessibility and localization](#15-accessibility-and-localization)
16. [Build order](#16-build-order)
17. [Testing, signing and release](#17-testing-signing-and-release)
18. [Rules that are not negotiable](#18-rules-that-are-not-negotiable)
19. [Open questions](#19-open-questions)

---

## 1. Prerequisites

| Need | Version or detail | Why |
| --- | --- | --- |
| Mac with Xcode | Xcode with the iOS 26.5 SDK and simulator | The project builds against iOS 26.5; deployment target is iOS 18 |
| Simulator | iPhone 17 Pro, iOS 26.5 | The device every screenshot and command in the docs uses |
| Apple Developer Program membership | Paid team account | Sign in with Apple, iCloud/CloudKit, Push, Wallet and App Groups need a real team and App ID. The simulator build runs without one only while those capabilities are off |
| Physical iPhone | iOS 18 or later | Haptics, Live Activities on the Lock Screen, Dynamic Island, VisionKit scanning and Wallet only work fully on a device |
| CloudKit Console access | Same team | Create the container, design the schema, deploy it to production, make the web API token for CloudKit JS |

The flight data provider account and key are the founder's and are not needed for the client until real feeds are wired ([status-and-roadmap.md](status-and-roadmap.md)).

## 2. Project and targets

### 2.1 Use the existing project

`apps/ios/PFLAY.xcodeproj` already exists and is the one to extend. It is hand-written (objectVersion 77) and uses a **file-system-synchronized group**: every `.swift` file under `apps/ios/PFLAY/` compiles automatically, with no edits to the project file.

The catch, which breaks builds if forgotten: every `README.md` and `.gitkeep` inside `PFLAY/` must be listed in the `membershipExceptions` set in `project.pbxproj`. Otherwise Xcode copies them into the bundle and the duplicate `README.md` names fail the build. Adding a README there means adding it to that list.

Command-line build and run:

```sh
cd apps/ios
xcodebuild -project PFLAY.xcodeproj -scheme PFLAY -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.5' -derivedDataPath build build
xcrun simctl boot "iPhone 17 Pro"            # if not booted
xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/PFLAY.app
xcrun simctl launch booted app.pflay.ios
xcrun simctl io booted screenshot out.png    # check the UI
```

### 2.2 Recreate it from scratch (only if the project file is lost)

1. Xcode → File → New → Project → iOS → App. Product name `PFLAY`, organization identifier `app.pflay`, interface SwiftUI, language Swift, storage None, no tests (they are added as separate targets later).
2. Bundle identifier `app.pflay.ios`. Change it by hand if Xcode proposes `app.pflay.PFLAY`.
3. Delete the generated `ContentView.swift` and `PFLAYApp.swift`, then drag `apps/ios/PFLAY/` in as a **folder** (not a group) so it becomes a synchronized folder.
4. Select the folder → File inspector → Target Membership → exclude every `README.md` and `.gitkeep`.
5. Apply the build settings in 2.3.

### 2.3 Build settings (PFLAY target) — Decided

| Setting | Value |
| --- | --- |
| `PRODUCT_BUNDLE_IDENTIFIER` | `app.pflay.ios` |
| `IPHONEOS_DEPLOYMENT_TARGET` | `18.0` |
| `SWIFT_VERSION` | `5.0` (Swift 5 language mode; move to 6 in its own change) |
| `TARGETED_DEVICE_FAMILY` | `1` (iPhone). iPad and Mac come in V2 (§2) |
| `INFOPLIST_KEY_UISupportedInterfaceOrientations` | Portrait |
| `INFOPLIST_KEY_CFBundleDisplayName` | `PFLAY` |
| Info.plist | Generated from build settings (`INFOPLIST_KEY_*`); no Info.plist file |
| `CODE_SIGN_STYLE` | Automatic |

### 2.4 Targets

| Target | Type | Bundle ID | Phase | State |
| --- | --- | --- | --- | --- |
| `PFLAY` | iOS App | `app.pflay.ios` | MVP | Exists |
| `PFLAYWidgets` | Widget Extension, with "Include Live Activity" | `app.pflay.ios.widgets` (Proposed) | MVP (§2: Live Activities, Dynamic Island) | Folder with README only |
| `PFLAYTests` | Unit Testing Bundle (Swift Testing) | `app.pflay.ios.tests` (Proposed) | Now | Empty folder, not a target |
| `PFLAYUITests` | UI Testing Bundle | `app.pflay.ios.uitests` (Proposed) | Now | Empty folder, not a target |
| `PFLAYWatch` | watchOS App | `app.pflay.ios.watchkitapp` (Proposed) | V1 (§2, §9) | Folder with README only |

When a target is added, make its folder a synchronized folder the same way, and add its READMEs to that target's `membershipExceptions`.

Shared code between the app and the widget (the Live Activity attributes, tokens, a few formatters) goes in a small local Swift package, `apps/ios/Packages/PFLAYKit` (Proposed), linked by both targets. That keeps the widget from compiling the whole app.

## 3. Capabilities, entitlements and Info.plist

### 3.1 Capabilities

Add each in Xcode → target → Signing & Capabilities. The identifiers below are **Proposed** until the App IDs are registered.

| Capability | Target | Identifier or setting | Phase | Spec |
| --- | --- | --- | --- | --- |
| Sign in with Apple | PFLAY | — | MVP | §9 (the only sign-in) |
| iCloud → CloudKit | PFLAY, PFLAYWatch | Container `iCloud.app.pflay` | MVP | §9, ADR 0002 |
| Push Notifications | PFLAY | — | MVP | §6, §9 |
| Background Modes | PFLAY | Remote notifications; Background fetch | MVP | §5.1 offline-first |
| App Groups | PFLAY, PFLAYWidgets, PFLAYWatch | `group.app.pflay` | MVP | Widget and Live Activity read the next node |
| Wallet | PFLAY | Pass type IDs issued by PFLAY's backend | MVP | §9 |
| Keychain Sharing | PFLAY, PFLAYWidgets | `app.pflay.shared` | MVP | Session token shared with the widget |
| Associated Domains | PFLAY | `applinks:pflay.app` | V1 | Universal links for shared, expiring timeline links (§5.12) |
| Apple Pay | PFLAY | Not needed: payment stays in the partner's checkout (ADR 0006). Add a Merchant ID only if a future ADR changes that | — | §5.4 |
| HealthKit | PFLAY | Read only | V2 | §9 |
| Siri / App Intents | PFLAY | No entitlement needed for App Shortcuts | V1 | §9 |

**WeatherKit is not a client capability.** The spec routes weather through PFLAY's servers (§9 table: "WeatherKit (via PFLAY's servers)"), so the backend calls the WeatherKit REST API and the app only reads the result.

### 3.2 Info.plist keys

Add as `INFOPLIST_KEY_*` build settings, or in the target's Info tab. Each usage string is one sentence on what the permission unlocks (§9 rule: ask in context, never at launch).

| Key | Value (draft copy) | Asked when |
| --- | --- | --- |
| `NSCalendarsWriteOnlyAccessUsageDescription` | "PFLAY adds your trip's flights and stays to your calendar." | Turning on calendar sync for a trip |
| `NSCalendarsFullAccessUsageDescription` | "PFLAY reads shared calendars so companions' plans show on your trip." | Only if the user enables companion calendars |
| `NSRemindersFullAccessUsageDescription` | "PFLAY creates reminders for packing, documents and follow-ups." | First packing list or follow-up (V1) |
| `NSLocationWhenInUseUsageDescription` | "PFLAY uses your location to show walking time to your gate and log where events happen." | Trip start |
| `NSLocationAlwaysAndWhenInUseUsageDescription` | "With auto-logging on, PFLAY adds arrivals and departures to your timeline in the background." | Only when auto-logging is turned on |
| `NSContactsUsageDescription` | "PFLAY matches people you meet with your contacts." | First saved encounter, and only if the picker is not enough (V1) |
| `NSCameraUsageDescription` | "PFLAY scans receipts and documents with the camera." | First receipt scan |
| `NSPhotoLibraryAddUsageDescription` | "PFLAY can save a trip album to your Photos." | Turning on the trip album (V1). The PhotosPicker itself needs no key |
| `NSFaceIDUsageDescription` | "PFLAY uses Face ID to unlock your document vault." | First vault open |
| `NSHealthShareUsageDescription` | "PFLAY reads sleep and steps on travel days to estimate transit strain." | Opt-in from Insights (V2) |
| `NSSupportsLiveActivities` | `YES` | — |
| `NSSupportsLiveActivitiesFrequentUpdates` | `YES` | — (gate countdowns update often on travel day) |
| `CFBundleURLTypes` | URL scheme `pflay` | — ([§9](#9-navigation-launch-and-deep-links)) |

## 4. Source layout

The existing tree stays. New folders are marked **new**.

```
apps/ios/
├── PFLAY/
│   ├── App/                    PFLAYApp.swift (entry, RootView with 5 tabs), Router (new), DeepLink (new)
│   ├── Core/
│   │   ├── Models/             Journey.swift, SampleJourney.swift, Schedule.swift (built); Models.swift + SampleData.swift for screens not yet on the store → add Phases, Gaps, Pack, Declarations, Emergency, Profile
│   │   ├── Store/              TripStore.swift (@Observable), Derived.swift (totals, ledger, incident totals) — built; AlertCenter: new
│   │   ├── Persistence/        local store + outbox (README only today)
│   │   ├── Sync/               CKSyncEngine bridge (README only today)
│   │   ├── Networking/         APIClient for the backend (README only today)
│   │   ├── Security/           Keychain, document vault encryption (README only today)
│   │   └── Intelligence/       on-device ranking, receipt parsing (README only today)
│   ├── DesignSystem/
│   │   ├── Tokens/             Color.ae*, Font.ae*, Space, Radius, Motion  (+ Materials, Elevation: new)
│   │   ├── Components/         StatusPill, glassCard, SectionLabel, CostMeter (+ StatusCard, TimelineNode, IncidentRow, AlertBanner, PriceCalendar, ComparisonMatrix: new)
│   │   └── Haptics/            Haptics.swift (+ throttle and merge rules: new)
│   ├── Features/
│   │   ├── CommandCenter/      §5.1  (+ PhaseRail, FreeTime: new)
│   │   ├── Journey/            §5.12 git-tree timeline (replaced the linear Timeline/, now removed)
│   │   ├── Cost/               §5.6
│   │   ├── Incidents/          §5.7
│   │   ├── StayChannel/        §5.11
│   │   ├── Events/       new   §5.16 events between phases
│   │   ├── Pack/         new   §5.13 pack inventory + declared sections
│   │   ├── Archive/      new   §5.13 close-out
│   │   ├── Emergency/    new   §5.14 emergency line
│   │   ├── Explore/            §5.2, §5.3
│   │   ├── Booking/            §5.4  (README only)
│   │   ├── Debrief/            §5.8  (README only; becomes the Journey's completed state)
│   │   ├── Wallet/             document vault and passes
│   │   ├── Insights/           insights
│   │   ├── Atlas/              §5.10
│   │   └── Profile/            §5.9
│   └── Resources/              asset catalog, localization (Localizable.xcstrings: new)
├── PFLAYWidgets/              Live Activity + widgets
├── PFLAYWatch/                V1
├── PFLAYTests/  PFLAYUITests/
└── Packages/PFLAYKit/   new   code shared by app and extensions (Proposed)
```

Rule for every feature folder: one `<Screen>View.swift` as the entry, sub-views in the same folder, no feature imports another feature's internals. Features talk through `TripStore` and the `Router`.

## 5. App architecture

### 5.1 One record, one store — Decided (ADR 0004)

The Journey Timeline is the single record. Every screen reads figures derived from its nodes and writes events back as nodes. Nothing a screen shows is stored separately (§3: "nothing a tab shows is stored separately").

The iOS store mirrors the web store in `apps/web/src/lib/store.tsx`:

```mermaid
flowchart LR
  subgraph Sources
    BOOK[Bookings / email import]
    FEED[Live feeds via backend]
    USER[User actions on any screen]
  end
  subgraph Store["TripStore (@Observable, @MainActor)"]
    NODES[(nodes: JourneyNode)]
    STATE[gate, decl, archived, frozen, rates, tripType]
    ALERTS[alerts]
  end
  subgraph Derived["Derived, never stored"]
    TOT[tripTotals]
    LED[ledger: time + cash]
    PH[phase rail counts]
    INC[incident log]
    GAP[gap status]
  end
  BOOK & FEED & USER -->|addNode / updateNode| NODES
  FEED --> STATE & ALERTS
  NODES --> TOT & LED & PH & INC & GAP
  TOT & LED & PH & INC & GAP --> SCREENS[Command Center, Cost, Incidents, Journey, Archive, Atlas]
  NODES <-->|CKSyncEngine| CK[(CloudKit private DB)]
```

```swift
import Observation

@MainActor @Observable
final class TripStore {
    private(set) var nodes: [JourneyNode]
    var gate: String = "B38"
    var decl: Declarations = .sample
    var archived = false
    var frozen: Frozen?                 // totals and rates frozen at archive
    var rates = Rates(work: 60, leisure: 25, night: 80)   // Profile §5.9, EUR/h
    var tripType: TripType = .work
    let alerts = AlertCenter()

    /// The rates that price this trip: frozen once archived (§5.12 Archive rule).
    var pricing: (rates: Rates, tripType: TripType) {
        if archived, let frozen { return (frozen.rates, frozen.tripType) }
        return (rates, tripType)
    }

    /// Appends an event before the first upcoming node, stamped now. Always pass `origin`.
    @discardableResult
    func addNode(_ new: NewNode, origin: Route) -> JourneyNode.ID { … }
    func updateNode(_ id: JourneyNode.ID, _ patch: (inout JourneyNode) -> Void) { … }
    /// Only manual nodes can be deleted; they stay as a trace and leave every total.
    func deleteNode(_ id: JourneyNode.ID, reason: String) { … }
}
```

**Built (AE-014 slice 1):** `Core/Store/TripStore.swift` follows this sketch with these differences: `addNode(_ n: NewNode, origin: Origin)` takes a `NewNode` (web `NewNode`) and an `Origin` whose raw value is the web route (`/trips/journey`, `/trips/cost`, …), so `origin` reads the same on both clients; `updateNode(_:_:)` takes a closure; alerts are `alerts: [TripAlert]` with `clearAlert(_:)` and a timed expiry (no `AlertCenter` yet); declared sections hold only `review` for now; the trip clock is `clockNow()` (11:42 Milan at creation, then real time) and `liveWait()`; the store is created with `TripStore()` (`simulateLive: false` turns the gate change off). The gate simulation lives in the store.

Inject it once at the root and read it with `@Environment(TripStore.self)`:

```swift
@main
struct PFLAYApp: App {
    @State private var store = TripStore(sample: true)
    @State private var router = Router()
    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(router)
                .tint(.aeAccent)
                .onOpenURL { router.open($0) }
        }
    }
}
```

Rules that follow from this:

- Views never read `SampleData` directly any more. `SampleData.journey` seeds the store (`TripStore()`), the same way `apps/web/src/lib/data.ts` and `journey.ts` seed the web store. Today Journey, Cost, Incidents and part of the Command Center follow this rule; Explore, Atlas, the Stay Channel and the Command Center's other cards still read `SampleData` until their slice.
- Every write carries `origin`, the screen that wrote it (`.stay`, `.cost`, `.pack`, `.emergency`, `.archive`), so the timeline can show where an event came from.
- Live behavior is simulated in the store, once, not in views (`TripStore.applyGateChange()`, as web did): five seconds after launch the gate flips B38 → B42, a node `gate` is inserted before node `n11` (a `.status` node on the flight, an incident only if `gateChangeQualifies`), the boarding node's detail changes to "Gate B42 · group 2 · seat 4A", a `.warning` haptic plays and an alert is raised.
- Derived figures are free functions over `[JourneyNode]` ([§6.3](#63-derived-figures)), so they are unit-testable and identical to web.

### 5.2 Concurrency

- `TripStore`, `Router` and `AlertCenter` are `@MainActor`.
- Network and CloudKit work runs in actors (`APIClient`, `SyncEngine`) and hops back to the main actor to mutate the store.
- Clock-driven UI (boarding countdown, layover timer) uses `TimelineView(.periodic(from:by: 1))`, not timers held in views.
- Repeating animations check `@Environment(\.accessibilityReduceMotion)`, as the existing glow code does.

## 6. Data model in Swift

Port the web types one to one. Field names match `apps/web/src/lib/journey.ts` so the CloudKit record and the future OpenAPI contract use the same names on both clients. The full field table is in [data-model.md](data-model.md).

### 6.1 Journey Timeline (§5.12)

```swift
enum NodeType: String, Codable, CaseIterable, Sendable {
    case transit, stay, incident, encounter, expense, note, milestone, event
    case status                     // a status change (gate, platform) that did not hurt; not an incident
}

enum AppleLink: String, Codable, Sendable {
    case wallet = "Wallet", calendar = "Calendar", contacts = "Contacts", photos = "Photos",
         maps = "Maps", weather = "Weather", reminders = "Reminders", applePay = "Apple Pay"
}

enum PhaseID: String, Codable, CaseIterable, Sendable {
    case plan, pack, preflight, flight, arrival, ontrip, prereturn
    case returnLeg = "return"
    case close
}

enum CostCategory: String, Codable, CaseIterable, Sendable {
    case flight = "Flight", hotel = "Hotel", food = "Food", transport = "Transport", unexpected = "Unexpected",
         activities = "Activities", services = "Services", trains = "Trains", art = "Art"
}

/// §5.16: what the traveller did between phases. Lives on a node with type == .event and manual == true.
struct EventInfo: Codable, Hashable, Sendable {
    enum Kind: String, Codable, CaseIterable, Sendable {
        case social = "Social meeting", cinema = "Cinema", sport = "Sport", relax = "Relax", gym = "Gym",
             club = "Club", restaurant = "Restaurant", museum = "Museum", show = "Show", tour = "Tour", custom = "Custom"
    }
    enum Payer: String, Codable, Sendable { case you = "You", partner = "Partner" }
    var kind: Kind
    var custom: String?             // name of a Custom event
    var start: Date                 // events record what already happened: start <= now
    var end: Date
    var people: [String]            // each also becomes an encounter node with parentEvent
    var payer: Payer
    var payerName: String?
    var recorded: Double?           // amount on the bill; your cash only when payer == .you
    var planned: Bool               // extra spend you paid also sets cost (delta vs plan)
    var gapId: String?              // free-time gap used: its minutes leave the time cost
    var receipt: Bool               // a photo marked as the receipt
}

/// §5.7: something that changed cost, time, inventory or safety. Lives on a node with type == .incident.
struct IncidentInfo: Codable, Hashable, Sendable {
    enum Kind: String, Codable, CaseIterable, Sendable {
        case delay = "Delay", cancellation = "Cancellation", missedConnection = "Missed connection", bag = "Bag",
             medical = "Medical", theft = "Theft", refusal = "Refusal at security", other = "Other"
    }
    enum Severity: String, Codable, Sendable { case low = "Low", medium = "Medium", high = "High", critical = "Critical" }
    enum Payer: String, Codable, Sendable { case traveller = "Traveller", airline = "Airline", insurer = "Insurer", unknown = "Unknown" }
    enum Impact: String, Codable, Sendable { case safe = "Safe", tight = "Tight", blocked = "Blocked" }   // on the next phase
    enum State: String, Codable, CaseIterable, Sendable {
        case open = "Open", needsDocument = "Needs document", claimDrafted = "Claim drafted",
             withInsurer = "With insurer", resolved = "Resolved"
    }
    enum Disposition: String, Codable, CaseIterable, Sendable {
        case refunded = "Refunded", claimed = "Claimed", absorbed = "Absorbed", falseAlarm = "False alarm"
    }
    var kind: Kind
    var severity: Severity          // default from kind + impact (web defaultSeverity)
    var payer: Payer = .unknown
    var impact: Impact = .safe
    var state: State = .open
    var disposition: Disposition?   // required once resolved
    var pinned = false              // pinned to the Emergency line
    var packDiff = false            // pack diff attached to the claim
}

struct JourneyNode: Identifiable, Codable, Hashable, Sendable {
    enum Lane: Int, Codable, Sendable { case trunk = 0, branch = 1 }
    enum State: String, Codable, Sendable { case done, upcoming }

    var id: String
    var at: Date                    // instant; shown as local time + UTC (web: time, utc)
    var timeZone: String            // IANA id of the place, e.g. "Europe/Rome"
    var type: NodeType
    var title: String
    var detail: String
    var place: String
    var coords: String              // "45.6318N 008.7262E"; add lat/lon when MapKit snippets ship
    var weather: String?
    var cost: Double?               // delta vs plan, EUR (branch totals, debrief)
    var amount: Double?             // actual spend, EUR (cost dashboard)
    var category: CostCategory?
    var phase: PhaseID
    var origin: String?             // route that wrote it, when not from the plan
    var waitMin: Int?               // elapsed wait or delay (time cost, non-cash)
    var manual: Bool = false        // added by the traveller: only these can be deleted
    var deleted: Deletion?          // stays as a trace, leaves every total
    var attachments: [Attachment] = []
    var event: EventInfo?           // §5.16, on .event nodes
    var parentEvent: String?        // on encounter nodes written by an event
    var incident: IncidentInfo?     // §5.7, on .incident nodes
    var statusOf: String?           // on .status nodes: the node whose status changed
    var rateOverride: Double?       // EUR/h for this node only
    var companyPaid: Bool?          // business trip: false = personal; unset = company (web Business view)
    var chargeTo: String?           // business trip: branch charged; unset = the trip's branch
    var source: String              // "Cirium", "Apple Pay", "You"
    var lane: Lane = .trunk
    var branch: String?
    var fork = false                // a branch leaves the trunk here
    var merge = false               // the branch rejoins here
    var state: State
    var links: [AppleLink] = []
    var media: Media?
    var person: Person?
    var pending: Bool?              // nil = from the plan; true = not yet in iCloud ("Waiting to sync")

    struct Deletion: Codable, Hashable, Sendable { var at: Date; var reason: String }
    struct Attachment: Codable, Hashable, Sendable, Identifiable {
        var id: String; var kind: Kind; var name: String; var asset: String; var size: Int
        enum Kind: String, Codable, Sendable { case photo, video }
    }
    struct Media: Codable, Hashable, Sendable {
        var kind: Kind; var label: String; var duration: String?
        enum Kind: String, Codable, Sendable { case photo, voice }
    }
    struct Person: Codable, Hashable, Sendable { var name: String; var role: String; var context: String }
}

struct Branch: Identifiable, Codable, Hashable, Sendable {
    var id: String
    var name: String                // named after its cause
    var cause: String
    var status: Status              // .merged or .open
    var cost: Double
    var minutes: Int
    enum Status: String, Codable, Sendable { case merged, open }
}
```

**Built:** `Core/Models/Journey.swift` (this model, plus `Origin`, `NewNode`, `incidentOf`, `isSafetyIncident`, `isOpenIncident`, `gateChangeQualifies`) and `Core/Models/SampleJourney.swift` (the web sample trip, node for node). Not ported yet: `train: TrainInfo` (comes with rail in Explore).

**Web uses strings for time, iOS uses `Date`.** Web keeps `time`/`utc` as fixed strings so server and browser render identical markup. iOS has no such constraint: store the instant plus the place's time zone, and format "08:52 · 06:52Z" at display time (§4: local time with the UTC offset in tertiary text).

`amount` and `cost` stay separate on purpose: a €18 meal during a delay is €18 of spend and +€18 against the plan; a planned €22 shuttle is spend with no delta.

**Incident rules** (port from web `journey.ts`): severity defaults from kind and impact (`Blocked` → Critical; Medical, Theft, Refusal, Missed connection, Cancellation → High; Delay and Bag → High when Tight, else Medium; others Low). A gate or platform change is a `.status` node with `statusOf` unless it hurt (`gateChangeQualifies`: buffer under 45 min, missed bag or cash spent). `isOpenIncident` (not deleted, not resolved) blocks a clean archive; `isSafetyIncident` (Medical, Theft or pinned) shows the Emergency line. `incidentTotals` (in [§6.3](#63-derived-figures)) gives incident cash, time cost at the trip rate, minutes and open count; time is never billed.

Phase colors (timeline trunk, markers, phase headers; deviation branches stay yellow), same values as web `phaseColor`:

| Phase | plan | pack | preflight | flight | arrival | ontrip | prereturn | return | close |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hex | `#A1A1AA` | `#63E6E2` | `#5AC8FA` | `#0A84FF` | `#BF5AF2` | `#30D158` | `#FF9F0A` | `#FF375F` | `#8E8CFF` |

### 6.2 Supporting models

Port each from the named web file. Shapes in brief:

| Swift type | Web source | Fields |
| --- | --- | --- |
| `Phase`, `Check` | `lib/phases.ts` | `Phase { id, name, state: done/current/next/blocked, summary, live?, blocker?, checks }`, `Check { label, value, state: ok/pending/live/fail }`. Two sets: `flightPhases` (9) and `railPhases` (no flight: Depart/Arrive) |
| `Gap`, `AbsorbItem` | `lib/gaps.ts` | `Gap { id, from, to, place, window, kind: free/connection/overnight, minutesLeft, minimum, minimumLabel, walk, current?, done?, node?, absorb, tightOnly?, offer? }`; `AbsorbItem { group, label, state: ok/todo/skip, action? }` |
| `Bag`, `PackItem`, `RewardLine` | `lib/pack.ts` | `Bag { id, kind: Cabin/Checked/Personal item, name, color, tag?, weightKg?, segments }`; `PackItem { id, bag, name, category, qty, highValue? { serial?, photo?, declared? } }`; `ReturnStatus` Present/Missing/Damaged/Left behind; `RewardLine { segment, paid, card, program, expected, status: Posted/Pending/Missing }` |
| `Declarations` | `lib/declarations.ts`, `store.tsx` | `review: [SectionID: Review]` (unreviewed/reviewed/none) for medical, kids, pets, weapons; `Medication { name, dose (as written by the user), qty, bag, prescriptionPhoto, expiry, essential? }`; child, pet and weapon blocks; `WeaponStatus` Declared/Airline accepted/Refused/Not carried |
| `PartnerLine` | `lib/emergency.ts` | `{ id, name, labels, hours, covers, phone, chat, facetime?, secureLink?, assistanceDesk? }`; `ContactLabel` Medical/Legal/Police or local emergency/Insurer/Airline/Card benefit/Consular |
| `Rates`, `TripType`, `Ledger`, `Frozen` | `store.tsx` | `Rates { work, leisure, night }` EUR/h; `TripType` work/leisure; `Ledger { time, cash, waitMin, lines }`; `Frozen` = ledger + rates + tripType at archive |
| `Alert` | `store.tsx` | `{ id, text, route, level: watch/critical, expiresAt, leaving }` ([§11.1](#111-alert-lifecycle)) |
| Schedule (built: `Core/Models/Schedule.swift`, the times the Journey and Command Center need) | `lib/schedule.ts` | Committed times for the sample trip (boarding 14:05, gate close 14:20, departure 14:35, block 525 min, pickup 18:00, check-in 19:00) and gates (B38 326 m / 7 min / 332°; B42 412 m / 9 min / 047°). All countdowns, gaps and ETAs derive from it so they cannot drift apart |

### 6.3 Derived figures

These must give the same numbers as web. They are in `Core/Store/Derived.swift` (built, without the gap functions, which come with Free time); tests wait for the test target ([§17](#17-testing-signing-and-release)).

```swift
struct TripTotals { var spent: Double; var delta: Double; var variance: Double; var incidents: [JourneyNode] }

func tripTotals(_ all: [JourneyNode], estimate: Double) -> TripTotals {
    let nodes = all.filter { $0.deleted == nil }
    let spent = nodes.reduce(0) { $0 + ($1.amount ?? 0) }
    let delta = nodes.reduce(0) { $0 + ($1.cost ?? 0) }
    return TripTotals(spent: spent, delta: delta, variance: (spent - estimate) / estimate,
                      incidents: nodes.filter { $0.type == .incident })
}

/// Night rate applies 22:00–07:00 in the node's local time (§5.9, §5.12).
func isNight(_ node: JourneyNode) -> Bool {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: node.timeZone) ?? .current
    let h = cal.component(.hour, from: node.at)
    return h >= 22 || h < 7
}

func rate(for node: JourneyNode, rates: Rates, tripType: TripType) -> Double {
    if let o = node.rateOverride { return o }
    return isNight(node) ? rates.night : (tripType == .work ? rates.work : rates.leisure)
}

func timeCost(minutes: Int, rate: Double) -> Int { Int((Double(minutes) * rate / 60).rounded()) }

/// Cash = in-trip spend on the cost dashboard (food, water, transport, fees, incident spend), not booked fares.
func isCash(_ n: JourneyNode) -> Bool {
    n.deleted == nil && n.state == .done && (n.amount ?? 0) > 0 && n.category != .flight && n.category != .hotel
}

/// Minutes inside events that used a free-time gap (§5.16): not time cost.
func eventMinutes(inGap gapID: String, _ nodes: [JourneyNode]) -> Int {
    nodes.filter { $0.deleted == nil && $0.event?.gapID == gapID }
         .reduce(0) { $0 + max(0, Int($1.event!.end.timeIntervalSince($1.event!.start) / 60)) }
}

/// Gap buffer and status (§5.15): buffer = minutes left − minimum − walk.
func buffer(_ g: Gap, left: Int? = nil) -> Int { (left ?? g.minutesLeft) - g.minimum - g.walk }
func status(_ g: Gap, left: Int? = nil) -> GapStatus {
    if g.done { return .done }
    if g.kind == .overnight { return .overnight }
    let b = buffer(g, left: left)
    return b < 0 ? .missed : b < 45 ? .tight : .safe
}

/// Incidents (§5.7): cash stays cash; time is minutes × the node's rate, never billed.
struct IncidentTotals { var cash: Double; var time: Int; var minutes: Int; var open: Int }

func isOpenIncident(_ n: JourneyNode) -> Bool {
    n.type == .incident && n.deleted == nil && n.incident?.state != .resolved
}

func incidentTotals(_ all: [JourneyNode], rates: Rates, tripType: TripType) -> IncidentTotals {
    let list = all.filter { $0.type == .incident && $0.deleted == nil }
    return IncidentTotals(
        cash: list.reduce(0) { $0 + ($1.amount ?? 0) },
        time: list.reduce(0) { $0 + timeCost(minutes: $1.waitMin ?? 0, rate: rate(for: $1, rates: rates, tripType: tripType)) },
        minutes: list.reduce(0) { $0 + ($1.waitMin ?? 0) },
        open: list.filter(isOpenIncident).count)
}

/// A gate or platform change is an incident only if it hurt.
func gateChangeQualifies(bufferMin: Int, missedBag: Bool = false, cash: Double = 0) -> Bool {
    bufferMin < 45 || missedBag || cash > 0
}
```

`ledger(nodes, rates, tripType, liveWaitMin)` sums one line per done, non-deleted node with `waitMin > 0` (minutes × its rate), plus a live line for the current airside wait at the trip-type rate, minus the minutes of events that used that gap (`eventMinutes(inGap:)`). Time and cash are never added into one charge: the "Together" figure is awareness only and PFLAY never bills it (§5.12). Read prices through `store.pricing`, never `store.rates`, so an archived trip never changes when a Profile rate does.

## 7. Persistence and sync (CloudKit)

### 7.1 Where data lives — Decided (ADR 0002, §9)

| Data | Store |
| --- | --- |
| Journey Timeline nodes and branches, pack inventory, declared sections, notes, encounters, expenses | User's CloudKit **private** database |
| Documents (passport, visas, insurance) | CloudKit private database, encrypted fields |
| Live flight, rail, weather and bag status; search, booking, Stay Channel relay; push tokens | PFLAY backend |

The backend never receives the timeline. If iCloud is off, everything stays on the device and the Profile's You section reads "This device only, not syncing" (§5.9, §9).

### 7.2 Sync engine — Proposed (needs ADR 0005)

Use **`CKSyncEngine`** (iOS 17+) over a local store, with record types named explicitly, rather than SwiftData's automatic CloudKit mirroring. Reason: the web app reads the same container through CloudKit JS. SwiftData mirroring generates Core Data record types (`CD_` prefixed fields) that are awkward to read from JavaScript and cannot be renamed later. `CKSyncEngine` lets both clients share one readable schema.

Local store: SwiftData models (or plain Codable files for the first iteration) in the App Group container, so the widget and Live Activity can read the next node.

### 7.3 Record types

Same names as [data-model.md](data-model.md) "Moving to CloudKit". Create them in the Development environment, then deploy to Production before TestFlight.

| Record type | Key fields | References |
| --- | --- | --- |
| `Trip` | name, startsAt, endsAt, estimate, tripType, archived, frozenJSON | — |
| `JourneyNode` | every `JourneyNode` field; enums as strings; attachments as `CKAsset` | `trip` → Trip (delete self) |
| `Branch` | name, cause, status, cost, minutes | `trip` → Trip |
| `Bag`, `PackItem` | as §6.2; `returnStatus` set at archive | `trip`, `bag` |
| `Declaration` | section, review, payload (encrypted) | `trip` |
| `Document` | kind, expiresAt, status; number and scans in `encryptedValues` | — |

Rules:

- Use one custom zone, `Trips`, so `CKSyncEngine` can fetch changes incrementally.
- Sensitive fields (document numbers, declarations, medical data) go in `record.encryptedValues`, which CloudKit encrypts end to end.
- A node created offline gets `pending = true` and shows "Waiting to sync"; the engine clears it when the save succeeds (§5.12 Live state). Nodes are never dropped on error.

## 8. Design system

iOS follows the spec's §4 tokens: dark glass, SF Pro, spring motion. The web app's black tactical HUD theme is web-only and is not ported ([design-system.md](design-system.md)).

### 8.1 Color (§4) — `DesignSystem/Tokens/Tokens.swift`

| Token | Swift | Dark | Light | Use |
| --- | --- | --- | --- | --- |
| bg.base | `Color.aeBase` | `#0A0A0B` | `#FFFFFF` | App background |
| bg.elevated | `Color.aeElevated` | `#141416` | `#F5F5F7` | Grouped sections behind glass |
| bg.inset | `Color.aeInset` | `#1C1C1E` | `#EBEBF0` | Wells, input fields |
| label.primary / secondary / tertiary | `.primary`, `.secondary`, `.tertiary` styles | `#F5F5F7` at 100 / 64 / 38% | `#0A0A0B` at 100 / 60 / 36% | Headlines; supporting text; timestamps and sources |
| separator | `Color.aeSeparator` | white 10% | black 10% | 0.5 pt hairlines |
| accent | `Color.aeAccent` | `#0A84FF` | `#007AFF` | Actions, selection, links |
| accent.live | `Color.aeLive` | `#64D2FF` | `#0A84FF` | Real-time data and its glow only |
| status.onTime / watch / delayed / critical / info | `Color.aeOnTime` … `aeInfo` | system green / yellow / orange / red / indigo | same | Watch: delay risk ≥ 30%, variance 5–15%. Delayed: confirmed delay, variance > 15% |
| carbon | `Color.aeCarbon` | system mint | same | Carbon figures only |

Rules: status color always comes with a text label and an SF Symbol (`StatusPill` does this). Only one `accent.live` element pulses at a time. With Increase Contrast on (`@Environment(\.colorSchemeContrast) == .increased`), remove the glow and raise label.secondary to 85%. The app is dark-first; Light is a token swap, not a redesign.

### 8.2 Typography (§4)

Use text styles so Dynamic Type scales everything.

| Token | Swift | Face | Size / line (Large) | Weight | Use |
| --- | --- | --- | --- | --- | --- |
| display.hero | `Font.aeHero` | SF Pro Display | 40 / 44 | Semibold | Trip name, countdown |
| title.1 | `Font.aeTitle1` | SF Pro Display | 28 / 34 | Semibold | Screen titles |
| title.2 | `Font.aeTitle2` | SF Pro Display | 22 / 28 | Semibold | Card titles |
| headline | `Font.aeHeadline` | SF Pro Text | 17 / 22 | Semibold | Row titles |
| body | `Font.aeBody` | SF Pro Text | 17 / 22 | Regular | Body |
| callout | `Font.aeCallout` | SF Pro Text | 16 / 21 | Regular | Alert explanations |
| footnote | `Font.aeFootnote` | SF Pro Text | 13 / 18 | Regular | Sources, timestamps |
| caption | `Font.aeCaption` | SF Pro Text | 12 / 16 | Medium, +0.2 tracking, uppercase | Section labels |
| numeric.xl | `Font.aeNumericXL` | SF Pro Rounded | 48 / 52 | Semibold, monospaced digits | Live cost counter, gate |
| numeric.l | `Font.aeNumericL` | SF Pro Rounded | 28 / 32 | Medium, monospaced digits | Times, prices |
| numeric.m | `Font.aeNumericM` | SF Pro Rounded | 17 / 22 | Medium, monospaced digits | Inline figures |

Fix needed: `aeHero` currently maps to `.largeTitle` (34 pt). Use `Font.system(size: 40, weight: .semibold)` scaled with `@ScaledMetric`, or a custom style relative to `.largeTitle`. `aeNumericXL` uses a fixed 48 pt; wrap it in `@ScaledMetric(relativeTo: .largeTitle)` so it follows Dynamic Type.

Every changing number uses `.monospacedDigit()` and `.contentTransition(.numericText())`.

### 8.3 Spacing, radius, layout (§4)

| Token | Swift | Value |
| --- | --- | --- |
| space.1 … space.8 | `Space.s1` … `Space.s8` | 4, 8, 12, 16, 24, 32, 48, 64 pt |
| margin.screen | `Space.screen` | 20 pt on iPhone (32 on iPad and Mac, V2) |
| radius.card / sheet / control / chip | `Radius.card` … `Radius.chip` | 24 / 32 / 14 / 10 pt, always `RoundedRectangle(cornerRadius:style: .continuous)` |
| touch.min | — | 44 × 44 pt |
| card.gap | — | 12 pt between cards, 24 pt between sections |

### 8.4 Materials, depth and motion (§4)

| Token | Recipe | Use |
| --- | --- | --- |
| glass.ultraThin | `.ultraThinMaterial` + 1 pt inner stroke white 8% | Live cards over map or hero image (`.glassCard()`) |
| glass.thin | `.thinMaterial` | Sheets, tab bar |
| glass.chrome | `.regularMaterial` + `.saturation(1.2)` | Navigation bars when scrolled |
| glow.live | `accent.live`, blur 24, opacity 0.25 → 0.4 breathing over 3.2 s | Live data only; off with Reduce Motion (`.glassCard(live: true)`) |
| elevation.1 / 2 | shadow y 8 blur 24 black 30% / y 16 blur 48 black 40% | Card / modal (add `Elevation` enum) |
| spring.snappy | `Motion.snappy` (response 0.3, damping 0.85) | Toggles, chips |
| spring.smooth | `Motion.smooth` (0.45, 0.9) | Card expand, sheet |
| spring.bouncy | `Motion.bouncy` (0.5, 0.7) | Booking confirmed only |
| numeric.roll | `.contentTransition(.numericText())` | Every changing number |
| reduceMotion | all springs → 0.2 s crossfade, no glow, no parallax | `Motion.adaptive(_:reduce:)` |

On iOS 26, `.glassEffect()` (Liquid Glass) can replace the material recipes where available; keep the §4 recipe as the iOS 18 fallback behind `if #available(iOS 26, *)`.

### 8.5 Components (§4)

| Component | Spec | State |
| --- | --- | --- |
| `StatusPill` | SF Symbol + label, status color at 16% behind | Exists |
| `.glassCard(live:)` | Glass card, optional live glow | Exists |
| `SectionLabel` | Uppercase caption | Exists |
| `CostMeter` | Estimate vs actual bar, category segments, variance in numeric.m | Exists; add variance-threshold color change + `.soft` haptic |
| `StatusCard` | Icon, title, status pill, primary number (numeric.l), one-line impact, source and time in tertiary. Sizes: compact, standard, expanded | Partly (`LiveCardView`); add sizes and expand-in-place |
| `TimelineNode` | Time column, 2 pt rail, node (filled = done, ring = upcoming, pulsing = now), content card | Built inside the Journey (`JourneyRow`, `RowGraph`, `NodeMarker`) |
| `IncidentRow` | Severity bar, type icon, title, timestamp, cost impact, resolution chip | To build (inline in `IncidentLogView` today) |
| `AlertBanner` | What changed, what it means, one action; swipe to dismiss into the log | Partly (`alertBanner` in Command Center); see [§11](#11-alerts-and-haptics) |
| `PriceCalendar` | Month grid, cell tint = price quintile, dot = forecast | To build (Explore, V1) |
| `ComparisonMatrix` | Sticky header, one option per column, rows: total, door-to-door, changes, reliability, CO₂e, flexibility, comfort; best per row in accent | To build (V1) |
| `PhaseRail`, `GapCard` | §5.14, §5.15 | To build |
| `FlowLayout`, `ChipButton` | Wrapping row; selectable chip with count (checkmark when selected) | Exist |

## 9. Navigation, launch and deep links

### 9.1 Tabs — Decided (§3)

Five tabs over one trip object: Explore, Trips, Wallet, Insights, Profile. `RootView` in `App/PFLAYApp.swift` already builds them with the iOS 18 `Tab` API and a `.selection` haptic on change.

**Launch rule (§3):** open on Trips when a trip is within 24 hours or under way, otherwise on Explore. Today the app always opens on Trips; compute the initial tab from the store.

### 9.2 Routes

Each tab owns a `NavigationStack(path:)`. A `Router` (`@Observable`) holds the selected tab and one path per tab.

| Route | Screen | Spec | Web route |
| --- | --- | --- | --- |
| `.commandCenter` (Trips root) | Command Center | §5.1 | `/trips` |
| `.journey(node:phase:view:)` | Journey Timeline | §5.12 | `/trips/journey` |
| `.cost` | Cost dashboard | §5.6 | `/trips/cost` |
| `.incidents` | Incident log | §5.7 | `/trips/incidents` |
| `.stay` | Stay Channel | §5.11 | `/trips/stay` |
| `.events` | Events | §5.16 | `/trips/events` |
| `.pack` | Pack inventory + declared sections | §5.13 | `/trips/pack` |
| `.archive(step:)` | Archive close-out | §5.13 | `/trips/archive` |
| `.emergency(attach:)` | Emergency line (sheet, from SOS on every screen) | §5.14 | `/trips/emergency` |
| `.explore` / `.results` / `.booking` | Search, results, booking | §5.2–5.4 | `/explore` |
| `.wallet` | Documents and passes | §2 | `/wallet` |
| `.insights` / `.atlas` | Insights, Travel Atlas | §5.10 | `/insights`, `/insights/atlas` |
| `.debrief` | Debrief (Journey completed state) | §5.8 | — |
| `.profile(section:)` | Profile 01–07 | §5.9 | `/profile` |

### 9.3 Deep links — Proposed

Mirror the web hash links so a link copied on one client opens the same place on the other:

| Web | iOS URL |
| --- | --- |
| `/trips/journey#node=<id>` | `pflay://trips/journey?node=<id>` |
| `/trips/journey#phase=<id>` | `pflay://trips/journey?phase=<id>` |
| `/trips/journey#view=completed` | `pflay://trips/journey?view=completed` |
| `/trips/archive#close-out-1..3` | `pflay://trips/archive?step=1..3` |
| `/trips/emergency#attach=<node id>` | `pflay://trips/emergency?attach=<node id>` |

`Router.open(_ url:)` parses these. Notifications and the Live Activity carry the same URLs, so tapping "Gate changed" lands on the gate node. Universal links on `pflay.app` come with shared timeline links (V1).

## 10. Screens

Each screen below lists what to build, what it reads and writes, its states and its iOS status. "Same as web" names the file to port behavior from. Layout, interactions and states come from the spec section cited; read it before building the screen.

### 10.1 Command Center — §5.1 — `Features/CommandCenter/` — Partial

**Layout, top to bottom:**

1. **Alert banner** for live alerts ([§11.1](#111-alert-lifecycle)), above everything, collapsing away when none is left. Web: `components/AlertTicker.tsx`.
2. **Flight status header:** web now shows the flight itself instead of a trip title and leg code: flight number, status, gate, departure and arrival (web `flight` in `lib/data.ts`), and the route from `route` in `lib/schedule.ts` ("Nonstop · AZ 610", or each hub with inbound arrival, connecting flight and layover, tight under 60 min, plus total distance and ETE). Then the countdown to the next critical moment in numeric.xl ("Boarding in 42 min"). Background: destination photo under glass.ultraThin.
3. **Now card,** pinned and expanded: the next action only ("Go to Gate B42, 9 min walk. Boarding 14:05."), a map snippet (`Map` from MapKit) and one primary button: Navigate (opens Apple Maps walking directions, [§12.6](#126-location-and-maps)) or Show boarding pass (Wallet).
4. **Phase rail** (§5.14, [§10.12](#1012-phase-rail--514--featurescommandcenterphaserail--missing)).
5. **Connections and free time** (§5.15, [§10.13](#1013-connections-and-free-time--515--featurescommandcenterfreetime--missing)).
6. **Live status grid:** two columns of compact StatusCards: Flight, Weather, Bags, Hotel, Ground, Trip cost (web `useLiveCards()` in `lib/live.ts`; web also repeats them in the HUD bar on every page). Ordered by urgency; a card with news floats to the top with `Motion.smooth` and one glow pulse.
7. **Trip vitals strip:** time in transit, carbon so far, stress score, budget variance; numeric.m with a sparkline (Swift Charts).
8. **Recent incidents:** last 2 IncidentRows and "View log".
9. **Trip sections**, grouped as on web (`components/SubNav.tsx`): **Live** (Incidents, Stay channel, Emergency) and **Dossier** (Journey timeline, Cost, Events, Pack, Archive), each row with a live detail derived from nodes. Web shows them as a second nav column instead of a list at the end of the Command Center.

Web order today: flight status and Now card (the boarding countdown moved to the HUD bar next to SOS), live status, phase rail (detail closed until a phase is tapped or blocked), action queue (gaps, unresolved incidents, unreviewed declared sections), connections and free time. Follow that order.

**Built so far:** the gate (Flight card, Now card), the alert banner (dismiss, "On timeline", two-minute expiry), the Trip cost card (`tripTotals`) and the Journey, Cost and Incidents link details read the store; the boarding countdown runs on the trip clock to `Schedule.boarding`. Header, other cards and vitals are still sample data.

**Reads:** nodes (`tripTotals` for the cost card and vitals, incident nodes, Stay-origin node count), gate, decl, alerts. **Writes:** nothing directly; quick actions write through the screens they open.

**Interactions:** tap a card to expand in place (`Motion.smooth`, `.selection` haptic). Long-press for quick actions (Share ETA via `ShareLink`, Add expense, Report incident) with `.contextMenu`. Pull to refresh (`.refreshable`) shows "Synced 12s ago · 6 sources", with a `.light` haptic at the threshold. Mirrored in the Live Activity.

**States:** no active trip → next trip's countdown and pre-trip checklist, or "No trips yet. Forward a confirmation to trips@pflay.app". Loading → skeletons in final shapes (`.redacted(reason: .placeholder)`), cached data shown at once and stamped "as of 08:14". Offline → slim banner "Offline · showing data from 08:14 · alerts resume when connected"; stale cards show their age in status.watch. Failing source named on its card ("Gate data unavailable from airline, showing FlightAware").

### 10.2 Journey Timeline — §5.12 — `Features/Journey/` — Partial

The permanent record drawn as a git history. It replaced the linear `Features/Timeline/` (§5.5), now removed. Web: `app/trips/journey/`.

**Built (AE-014 slice 1):** `JourneyView` (totals, time-cost ledger card, filter chips with counts and ticks for filtered-out nodes, phase legend that filters, oldest / newest first, Live · Completed · Empty preview), `JourneyRow` (graph per row in a `Canvas`: trunk in phase colors, dashed upcoming, yellow branch lane, fork and merge curves, a marker per node type), `PhaseHeaderRow`, the Now line pinned as the upcoming section's header (trip clock, free time to boarding, buffer, Add node; the ring pulses unless Reduce Motion), `NodeDetailView` (facts, time cost and cash split, per-node rate, attachments, status history, media, person, origin, delete with a reason), `AddNodeSheet` (PhotosPicker photos and videos copied to the temporary folder, never uploaded) and `JourneyView(focus:phase:)` as the in-app deep link. Manual nodes show "Waiting to sync" because iCloud sync is not built (web flips to "Synced · iCloud" after 1.8 s as a demo; iOS does not claim a sync that does not happen). Not yet: long-press on the graph, swipe a branch, pinch density, export, `pflay://` URL deep links, Follow up reminders, the debrief score.

**Graph:** draw with SwiftUI `Canvas` (or `Path` in an overlay) over a `LazyVStack` of rows. Lane 0 = trunk, lane 1 = branch; a node with `fork` draws a curve from trunk to branch, `merge` draws it back. Trunk segments take the phase color ([§6.1](#61-journey-timeline-512)); branches are yellow. Done nodes solid, upcoming dashed (`StrokeStyle(dash:)`), the now node a ring that pulses (static with Reduce Motion). An abandoned path after a re-plan stays grey.

**Layout:** header with trip name, dates and totals strip (nodes, branches, cost delta, time delta). Filter chips All · Flights · Costs · Incidents · People · Media, each with a count; filtered-out nodes shrink to a tick so the branch shape stays visible. Rows: time (local + UTC) left, graph middle, title, detail, cost delta and source right. Expanded node: full detail, attachments, map snippet, weather at that place and time, linked items (Wallet, Calendar, contact, photos), edit history. Chronological, earliest first; live trips get a Newest first toggle and a sticky Now line.

**Time-cost rail:** a left rail keeps two running totals and their sum: Time (non-cash, `ledger`) and Cash (`isCash` nodes). Wait or delay nodes show their own time cost under the timestamp; food and water nodes stay cash, tagged consumption. Gap cards use the same split.

**Interactions:** tap to expand in place. Long-press a point on the graph to add a node there (note, expense, encounter, incident) — `addNode(…, origin: .journey)` with `manual = true`. Swipe a branch to rename or mark resolved. Pinch (`MagnifyGesture`) switches density between day overview and minute detail. Only manual nodes can be deleted, with a reason; they stay as a struck-through trace and leave every total. Export as PDF (`ImageRenderer` → PDF) or a private expiring link (V1).

**Encounters:** name and context required; time and place filled in; optional photo (PhotosPicker) and notes; offer to match a contact (`CNContactPickerViewController`, no permission needed) or create one. After the trip, "Who I met" groups people by city with a Follow up button that creates a reminder.

**States:** empty (dashed trunk, ghost node, "Your first trip starts here", Import from email / Add from Calendar / Plan in Explore); planned (all dashed, countdown, checklist nodes linked to Reminders); live (Now line, new branch opens with the §6 haptic, downstream nodes shift, offline nodes "Waiting to sync"); completed (all solid, header becomes the debrief score "3 deviations, +2h 40m, +€112", Export, Who I met, "Would you do this again?", read-only with an Edit toggle that logs changes); loading (skeleton graph); source failed ("Source unavailable", nodes never dropped).

**Deep links:** `node`, `phase`, `view=completed` ([§9.3](#93-deep-links--proposed)); scroll to and expand the target with `ScrollViewReader`.

### 10.3 Cost dashboard — §5.6 — `Features/Cost/` — Partial

Hero CostMeter (estimate vs actual, variance in status color), category breakdown (Flight, Hotel, Food, Transport, Unexpected) with drill-in to line items, variance alert list, receipts inbox (parsed, awaiting confirmation), incident line from `incidentTotals` (cash is already in the totals; time cost shown apart). All figures from `tripTotals` over nodes (built: the iOS view reads the store; Scan receipt writes a sample expense node with `origin: .cost`).

**Receipt scan:** VisionKit `VNDocumentCameraViewController` (or `DataScannerViewController` for live text) → on-device text recognition (Vision) → currency, VAT, category. Low-confidence parses are flagged for review and not counted until confirmed. A confirmed receipt writes `addNode(type: .expense, amount:, category:, origin: .cost)` and plays `.light`. Currency shows in the home currency with the original in tertiary text.

**Empty:** "Add your first expense or scan a receipt", with an estimate drawn from bookings.

### 10.4 Incident log — §5.7 — `Features/Incidents/` — Partial

Web (`app/trips/incidents/IncidentLog.tsx`) is the reference:

- **Totals strip:** cash, time cost (minutes × trip rate via `pricing`, frozen once archived) and their "awareness" sum, with cash restated alone. Time is never billed.
- **Report form:** kind, title, time (trip clock), place, minutes, cash, impact, pin to the Emergency line. Severity shows its default as you pick kind and impact. Medical and Theft reach the Emergency line automatically. Writes `addNode(type: .incident, incident:, manual: true, origin: .incidents)`.
- **Per incident:** kind · severity and impact pills, payer picker, state picker (Open → Needs document → Claim drafted → With insurer → Resolved); Resolve asks for a disposition (Refunded, Claimed, Absorbed, False alarm). Attach receipts (photo, video, PDF; a "Needs document" incident returns to Open), attach the pack diff, Send to insurer (sets With insurer and writes a note node), pin/unpin to the Emergency line, Emergency line link for safety incidents (`attach=<id>`), delete with a reason if manual. Locked when archived or deleted.
- **Status changes** (`.status` nodes) are listed apart and never counted.

Older notes from the spec that still apply: reverse-chronological IncidentRows filtered by type (delay, cancellation, baggage, overbooking, medical, other), derived from incident nodes (built: the iOS log reads incident and status nodes from the store, read-only; the report form, pickers and claim workflow are next). Detail page: time, sources, affected segments, cost breakdown ("3h delay: €47 meals + €180 lost productivity at your €60/h rate", priced through `pricing`), resolution status, entitlement ("EU261: you may claim €600") with a prefilled claim. Auto-detected incidents are labeled "Detected from flight data" and editable. Empty: "Clean run. No incidents logged".

### 10.5 Stay Channel — §5.11 — `Features/StayChannel/` — Partial

Header (property, photo, reservation ref, dates, room, status; tap opens the booking in Wallet), people strip (photo, name, role, local time, typical reply time), pinned essentials (check-in, door code, Wi-Fi, house rules, parking; unpinnable), thread with Translate toggle (Apple `Translation` framework, `.translationPresentation`), request cards (early check-in, late checkout, extra bed, airport pickup, room change, repair; Requested → Accepted/Declined → Done; accepted charge writes an expense node), composer (quick replies, templates, attachments, Share my arrival time).

Live context: when the flight is delayed, draft the front-desk message with the new arrival time; send with one tap. "Mark as issue" writes an incident node with an expected response time; late responses escalate (manager, then PFLAY support). Every write uses `origin: .stay`. States: not yet replied, outside staffed hours, offline outbox, late reply (watch chip + Escalate), translation failed (original + Retry). Read-only 14 days after checkout. Haptics: reply `.light`, request accepted `.success`.

The relay itself is backend (V1); keep the staff reply simulated until then, as today.

### 10.6 Pack inventory and declared sections — §5.13 — `Features/Pack/` (new) — Missing

Web: `app/trips/pack/` and `Declarations.tsx`, data in `lib/pack.ts`, `lib/declarations.ts`.

- **Bags:** cabin, checked, personal item; tag, color, photo (PhotosPicker or camera), weight; linked segments.
- **Items per bag:** clothes, electronics, documents, valuables; high-value items carry serial or photo and an optional declared value (insurance only).
- Documents and loyalty are **referenced** from Profile and Wallet, never retyped.
- Everything starts Packed; nothing is marked missing until the archive check.
- The list is copied onto the timeline as its **root node** (`n0`); its detail reflects declared-section review state ("declared sections 3/4 reviewed").
- **Declared sections:** Medical, Kids, Pets, Weapons. Each is unreviewed until the user marks it reviewed or "none on this trip". An unreviewed section **blocks the Pack phase** on the rail but never blocks booking. Store what the user enters and nothing more ([§18](#18-rules-that-are-not-negotiable)).
- Writes: section review → `updateNode`/`addNode(origin: .pack)`.
- If no inventory exists 24 h before the first segment, create a reminder (EventKit, V1).

### 10.7 Archive close-out — §5.13 — `Features/Archive/` (new) — Missing

Web: `app/trips/archive/`. Available only after the last segment. Three steps:

1. **Bag check:** packed list beside a Present / Missing / Damaged / Left behind picker per bag and item. Missing or stolen writes an incident node (time, place, bag, item) and offers the insurance hand-off export (PDF + JSON with inventory, photos, serials, segment). PFLAY does not file the claim.
2. **Rewards check:** per paid segment: card used (typed by the user, no card data stored), program, expected miles or points, status Posted / Pending / Missing; Missing links to the partner's claim page.
3. **Close-out report:** route, costs vs estimate, PFLAY fees, incidents, time cost and cash (frozen), bag result, rewards result, people met. Export PDF and JSON. Archiving calls `store.freeze(ledger)` and sets `archived = true`; the trip becomes read-only except notes and late reward updates.

The archive cannot close clean while a declared weapon, pet or essential medication is unmarked, or while any incident is unresolved (`isOpenIncident`; the report links to the first one in the incident log). A missing bag or medication writes a structured incident (`incidentOf(.bag / .medical, payer: .insurer, state: .claimDrafted, packDiff: true)`). The report shows incident cash, time and open count. **Archived trips list:** completed trips newest first; route, total, incidents, pending rewards, bag exceptions, a flag until rewards and insurance exports clear.

### 10.8 Emergency line — §5.14 — `Features/Emergency/` (new) — Missing

Web: `app/trips/emergency/`, data `lib/emergency.ts`. Presented as a sheet from an **SOS button on every screen** (a toolbar item in each tab's root), in the critical color, visually distinct from the rail.

- First row: local emergency number for the current country (112, 911 …), handed to the Phone app.
- Partner lines the user has on this trip (insurer medical, legal, card benefit, airline special assistance, consular), each with hours, what it covers and labels.
- Channels: Call (Phone app, works offline), Chat (in-app thread with trip ref, phase and location if allowed; waits for connection), Video (FaceTime only when the partner publishes an endpoint; PFLAY opens FaceTime and never proxies).
- From an incident node, `attach=<node id>` attaches the node and the pack diff before connecting.
- **Nearest jail**, now and on arrival (web `nearestJails` in `lib/emergency.ts`: name, address, authority, distance and drive time from the airport, masked phone), with Apple Maps and call actions, so the consulate and legal line can be pointed there. Sample data; a real source must be verified with local police.
- Pinned and safety incidents (`isSafetyIncident`) can be attached from the incident log.
- Police and ambulance stay on the official number; an assistance desk is never a substitute dispatch. The Weapons section is never used here.

Calling is `openURL(URL(string: "tel:112")!)` behind a confirmation — **disabled in demo builds** ([§18](#18-rules-that-are-not-negotiable)). Add a `DEMO` compilation condition and show "Demo: would call 112" instead.

### 10.9 Explore and results — §5.2, §5.3 — `Features/Explore/` — Partial (search is V1)

Smart field that parses into chips (origin, destination, dates, travelers, modes); mode segments All · Flights · Hotels · Trains · Cars · Experiences; multi-city builder; PriceCalendar with drag-to-select (`.selection` per day crossed) and forecast dots. Results: sort bar (Best · Cheapest true price · Fastest door-to-door · Greenest), list/matrix toggle, true total as hero number with breakdown, door-to-door, CO₂e, reliability, smart alternatives strip; matrix pins up to 4 (`.light` on pin/unpin). States per §5.2–5.3, including "Price rechecking" blocking booking.

**Flight preview minimap** (web: `routeGlobe()` in `lib/worldmap.ts`): a small globe turned to face the picked fare's route, drawn as great circles between its airports (each fare carries `route`, positions in `airports`), with distance, duration, stops and times; tapping a fare previews it. On iOS use `Map` with `MapPolyline(coordinates:contourStyle: .geodesic)`, or a `Canvas` orthographic projection.

### 10.10 Booking — §5.4 — `Features/Booking/` — V1

**Decided (ADR 0006, CLAUDE.md): payment never touches PFLAY.** Booking is a hand-off, as on web (`explore/useBook.ts`, `/explore/return`): Review (itinerary, itemized true price, fare rules in plain language, PFLAY's fee as its own line when the partner quotes one), then **Book at <partner>** opens the partner's checkout (`POST /v1/checkout` returns its URL; open it in `ASWebAuthenticationSession` or Safari, never a card form in the app). On return the app polls `GET /v1/checkout/{id}` until the partner confirms; deep-link partners take a confirmation code. Confirmation: `Motion.bouncy`, `.success` haptic, a "Booked · …" milestone node, Wallet passes when the partner supplies them. Apple Pay appears only inside a partner's checkout that offers it. Sandbox offers carry a Sandbox badge. Price change mid-booking → blocking sheet old vs new with cause (`.warning`). Payment failure keeps details. Partial multi-supplier booking shows confirmed segments, hold and refund path.

### 10.11 Debrief — §5.8 — Journey completed state — V1

The debrief is the Journey Timeline's completed state plus the summary score (§5.12): efficiency 0–100 with four tiles, where the money went, what went wrong, what worked, "Next time" suggestions, "Would you do this again?", offset option. Generated 2 h after landing home with a single `.success` notification. Export PDF or expense pack (CSV + receipts). Missing data listed ("2 receipts missing").

### 10.12 Phase rail — §5.14 — `Features/CommandCenter/PhaseRail` — Missing

Web: `components/PhaseRail.tsx` + `lib/phases.ts`. Horizontal rail of 9 phases (Plan, Pack, Pre-flight, Flight, Arrival, On trip, Pre-return, Return, Close), one current, the rest done, not yet or blocked. Opening a phase shows only its checks (§5.14 table). A blocked phase shows the single missing item and its fix ("Boarding pass AZ 610 is not in Wallet · Add to Wallet"), never a list. Flight and Return stay live without opening. Tight or missed-risk gaps show on the Flight phase. Each phase shows its node count and links to `journey?phase=<id>`. No-flight trips collapse to Depart / Arrive. Live values (gate, gate window) come from the store.

### 10.13 Connections and free time — §5.15 — `Features/CommandCenter/FreeTime` — Missing

Web: `components/FreeTime.tsx` + `lib/gaps.ts`. One gap card per gap between committed points: from/to with place, minutes left (live countdown for the current gap via `TimelineView`), minimum (carrier MCT, gate cut-off or process time), walk (Maps), buffer = left − minimum − walk, status (safe / tight < 45 / missed < 0 / overnight). Inside, one list ordered by what the next phase needs: Next phase needs, Walk and buffer, Connection care, Overnight. Tight buffer shows only gate, water and the airline desk. Partner offers appear only once the buffer is safe and never hide the countdown. Suggestions are actions already on the trip, never new bookings. Medication rows repeat reminders the user set and never suggest doses. The airside gap follows the live gate (walk time and Maps link change with it). Show the time cost of the minutes left at the profile rate.

### 10.14 Wallet — §2, §9 — `Features/Wallet/` — Partial

Document vault (passport, visas, insurance) end-to-end encrypted, unlocked with Face ID (`LAContext`); documents appear as status only in lists ("Passport: valid, expires 2031"), never the number. Passes: boarding passes and hotel keys via PassKit (`PKAddPassesViewController`); if Wallet is declined, passes show inside PFLAY only. Each pass links to its timeline node.

### 10.15 Insights and Travel Atlas — §5.10 — `Features/Insights/`, `Features/Atlas/` — Partial

Insights: every figure computed from archived trip history (frozen close-out records, web `lib/history.ts`) plus the live trip built from nodes and the ledger (web `lib/insights.ts`), with scope filters (year, trip, work/leisure, archived only): money split, cash vs time cost, estimate vs actual per trip, delay cost by cause, buffer used vs idle, claims and rewards, efficiency with its four inputs, repeat patterns, carbon by mode. Same as web: `app/insights/`.

Atlas: year scrubber and stats strip; world heatmap (MapKit overlays or a pre-rendered country shape set) filled by days spent (web: countries shaded by days from `atlasVisits`, keyed by ISO 3166-1 numeric code; the year buttons filter the map, stats, heatmap and region counts — `lib/atlas.ts`); region × month heatmap with countries-visited bars (Swift Charts `RectangleMark`); 52 × 7 travel-day calendar; progress per continent and goals; milestones linking to trips. Measure switch: days, spend, carbon. Share card "Year in Travel" with exact dates removed by default (`ImageRenderer` + `ShareLink`). All computed on device from trip history.

### 10.16 Profile — §5.9 — `Features/Profile/` — Partial

Sections 01–07 with jump links: You (Sign in with Apple, iCloud sync status and devices, name and photo, documents as status only, masked loyalty numbers, companions), Travel defaults, Value of time (work €60/h, leisure €25/h, night 22:00–07:00 €80/h, with a delay calculator; writes `store.rates`), Alerts (Calm / Standard / Full; locked: cancellation, gate change under 45 min, missed-connection risk; optional: platform change, delay risk threshold default 30%, baggage, document expiry; each previews its banner and haptic), Journey and people, Apple permissions (one row per service: status, what it feeds, Enable or Revoke; Not asked rows ask only when Enable is pressed), Privacy (export my data, delete account with confirmation). If iCloud is off: "This device only, not syncing". A document within 6 months of expiry shows Watch and creates a reminder.

### 10.17 Events — §5.16 — `Features/Events/` (new) — Missing

What the traveller did between phases, each a Journey Timeline node, so there is no second ledger. Same as web: `app/trips/events/EventsSector.tsx`. Reachable from the Dossier links and from an Events mode in Explore (PFLAY records events; it does not sell tickets).

**Layout:** "Log an event" button, then events newest first: kind and times, place, payer and amount, "Used free time" when linked to a gap, people chips linking to their encounter nodes, "On timeline" link, Delete.

**Form:** title, kind (or Custom with its name), place (a Maps pin), start and end (local; start not later than now; inside the airside wait if a gap is used), people (Contacts picker or a name typed once), amount and payer (You or Partner), planned or extra, category for your cash (Activities, Food, Transport), notes, photos or video with one marked as the receipt (`PhotosPicker`), "used this free time". Validation errors in one line.

**Writes:** one `.event` node (`manual = true`, `origin: .events`, `pending` until saved; `lane = .branch` if it replaced a planned block) and one encounter node per person with `parentEvent`. `amount`/`category` only when you paid; extra spend you paid also sets `cost`. `.success` haptic.

**Rules:** time inside an event is not time cost; the gap card lists the events that used it. Delete asks for a reason and retires the event and its people as struck-through traces. After archive, nothing changes the frozen totals. The archive close-out shows count, Activities total, people and open receipts (you paid, no receipt).

## 11. Alerts and haptics

### 11.1 Alert lifecycle

Same behavior as the web ticker (`apps/web/src/lib/store.tsx`, `components/AlertTicker.tsx`), adapted to iOS:

- An alert lives in `store.alerts` with `id`, three-part `text` (what changed · what it means · what to do, §1), `level` (watch or critical), a target route and `expiresAt`.
- It leaves when the user acts on it (dismiss, swipe into the log, or opens it on the timeline) or when it goes stale. The gate-change alert is stale after 2 minutes, when the gate card already carries the news.
- On leave, mark it `leaving`, animate it out (crossfade with Reduce Motion), remove it after 0.5 s. Schedule expiry with a single `Task` that sleeps until the earliest `expiresAt`.
- On iOS the strip is the `AlertBanner` at the top of the Command Center. Several alerts merge into one banner ("3 updates on your flight", §6). A swipe dismisses it into the log with a `.soft` haptic.
- VoiceOver: post `AccessibilityNotification.Announcement("Gate changed. Now B42, 9 minutes' walk. Double-tap to navigate.")` with the same three-part structure.

### 11.2 Haptic map — §6

Extend `DesignSystem/Haptics/Haptics.swift` so every row below has one function, and nothing else in the app reuses the three alert haptics.

| Moment | Visual | iOS haptic | Watch | Sound |
| --- | --- | --- | --- | --- |
| Critical: cancellation, missed connection, gate closing | Card rises, red pill, one glow pulse | `.error` + 2 heavy impacts 120 ms apart (`Haptics.critical()`, exists) | `.failure` | Critical tone (respects silent mode) |
| Gate or platform change | Old value struck through, rolled to new, cyan glow | `.warning` (`Haptics.warning()`, exists) | `.notification` | Soft chime |
| Delay confirmed | Times roll, downstream nodes shift | `.impact(.medium)` (add) | `.directionUp/Down` | None |
| Boarding now / doors closing | Countdown hits zero, Now card swaps | `.impact(.rigid)` × 3 rising (add) | `.start` | Optional |
| Booking confirmed | Itinerary assembles, bouncy check | `.success` (exists) | `.success` | Confirmation tone |
| Price changed during booking | Sheet slides up, old price struck | `.warning` | none | None |
| Expense added / receipt parsed | Item drops into bar, total rolls | `.impact(.light)` (exists) | none | None |
| Budget crosses a variance threshold | CostMeter segment turns yellow or orange | `.impact(.soft)` (add) | `.notification` if enabled | None |
| Card expand / collapse | `Motion.smooth` | `.selection` (exists) | none | None |
| Pull to refresh threshold | Rail stretches then snaps | `.impact(.light)` | none | None |
| Date range drag | Cells fill | `.selection` per day | none | None |
| Matrix pin / unpin | Column slides | `.impact(.light)` | none | None |
| Swipe to log or dismiss alert | Banner folds into log icon | `.impact(.soft)` | none | None |
| Landed home: debrief ready | Trip card flips to report | `.success`, once | `.success` | None |
| Property replies / accepts request | Message slides in; card turns green | `.light`; accepted `.success` | `.notification` | Soft tick |

**Rules to enforce in code** (a `HapticCenter` wrapping `Haptics`):

- At most one alert haptic (critical, warning, medium) within 10 s; later ones in the window are dropped and their alerts merge into one banner.
- Quiet hours (Focus) and Calm mode drop everything below critical to silent banners.
- Reduce Motion keeps haptics; only movement changes.
- When the system has haptics off, fall back to sound and visuals.
- Call generators from the main actor; call `.prepare()` before time-critical haptics (boarding countdown).

## 12. Apple services

Per §9: Sign in with Apple is the only sign-in, iCloud is the default store, every other service is optional and asked in context with one sentence on what it unlocks. Settings → Privacy (Profile 06–07) lists each with status, what PFLAY stores and a revoke link.

| Service | Framework | Phase | Asked when | If declined |
| --- | --- | --- | --- | --- |
| Sign in with Apple | AuthenticationServices | MVP | Onboarding | Search works; trips need an account |
| iCloud | CloudKit private DB | MVP | No prompt | Device only, banner says nothing syncs |
| Wallet | PassKit | MVP | First booking or import | Passes inside PFLAY only |
| Calendar | EventKit | MVP | Turning on calendar sync for a trip | Email import still works |
| Weather | WeatherKit via PFLAY's servers | MVP | No prompt | — |
| Notifications | UserNotifications, ActivityKit | MVP | First trip goes live | Alerts in-app only |
| Location and Maps | CoreLocation, MapKit | MVP | Trip start | Manual check-ins, no automatic nodes |
| Contacts | ContactsUI picker | V1 | First saved encounter | Encounter stays in PFLAY |
| Photos | PhotosUI `PhotosPicker` | V1 | Attaching a photo (no permission) | Camera only |
| Reminders | EventKit | V1 | First packing list or follow-up | Lists stay in PFLAY |
| Apple Pay | — | Not used | — | Payment happens in the partner's checkout (ADR 0006), which may offer Apple Pay itself |
| Siri and Shortcuts | App Intents | V1 | No prompt | — |
| Apple Watch | watchOS, WidgetKit | V1 | Paired | — |
| Health | HealthKit (read only, off by default) | V2 | Opt-in from Insights | Sleep and stress hidden |
| Focus | Focus filter (App Intents) | V2 | Suggested when a trip goes live | — |
| CarPlay | CarPlay | V2 | Connecting to the car | — |

### 12.1 Sign in with Apple

`SignInWithAppleButton` in onboarding → send the identity token and authorization code to the backend `auth` domain, which validates it and returns a session token kept in the Keychain (shared access group for the widget). Check `ASAuthorizationAppleIDProvider().getCredentialState(forUserID:)` at launch and on `credentialRevokedNotification`; on revoke, sign out and keep local data until the user chooses. The relay email is never shown in full in lists.

### 12.2 CloudKit

Container `iCloud.app.pflay` (Proposed). Check `CKContainer.accountStatus()` at launch to drive the "not syncing" banner. Sync via `CKSyncEngine` ([§7](#7-persistence-and-sync-cloudkit)). For CloudKit JS on the web app, enable web services for the container in CloudKit Console and create an API token; it is the same container and the same record types.

### 12.3 Notifications and push

Request authorization when the first trip goes live, not at launch. Register for remote notifications and send the APNs token to the backend `notifications` domain. Categories: `GATE_CHANGE`, `DELAY`, `CRITICAL`, `DEBRIEF_READY`, `STAY_REPLY`, each with one action ("Navigate", "View on timeline"). Critical alerts use time-sensitive interruption level (`.timeSensitive`); the Critical Alerts entitlement needs Apple's approval and is not assumed. Payloads carry the deep link URL. On receipt, the **client** writes the timeline node, never the server (architecture.md, live update flow).

### 12.4 Wallet (PassKit)

Boarding passes and hotel keys are signed `.pkpass` files the backend issues; the app adds them with `PKAddPassesViewController` and checks `PKPassLibrary().containsPass(_:)` to drive the Pre-flight check "Wallet passes loaded" and the blocked-phase fix "Add to Wallet".

### 12.5 Calendar and Reminders (EventKit)

Use write-only access (`requestWriteOnlyAccessToEvents`) for trip blocks; ask for full access only if companion calendars are enabled. Reminders (V1): `requestFullAccessToReminders`, for packing, document expiry and encounter follow-ups.

### 12.6 Location and Maps

When-in-use location at trip start. Navigate buttons open Apple Maps with walking, driving or transit directions:

```swift
let item = MKMapItem(placemark: MKPlacemark(coordinate: gateCoordinate))
item.name = "Gate B42, Milan Malpensa Terminal 1"
item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeWalking])
```

Live walk and drive ETAs use `MKDirections.calculateETA`; until then, the sample estimates in `schedule` stand in (same as web). Background location only when auto-logging is on.

### 12.7 Camera and scanning

Receipts and documents: `VNDocumentCameraViewController` + `VNRecognizeTextRequest`, all on device. Parsing runs in `Core/Intelligence`.

### 12.8 Siri and App Intents (V1)

App Shortcuts with the §9 launch phrases: "What's my next node?", "Log an incident", "Who did I meet in Lisbon?". Each intent reads or writes through `TripStore`.

## 13. Widgets, Live Activities and Watch

### 13.1 Live Activity — MVP (§2, §3 flow C)

Starts 24 hours before the first segment (flow C step 1), from the app or a push-to-start token. Ends when the trip lands home.

```swift
import ActivityKit

struct TripActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var phase: String              // "Pre-flight"
        var nextMoment: String         // "Boarding"
        var nextAt: Date               // countdown target (Text(timerInterval:))
        var gate: String?              // "B42"
        var statusRaw: String          // Status rawValue
        var impact: String             // "Gate moved · +2 min walk · boarding unchanged"
        var updatedAt: Date
    }
    var tripName: String               // "New York Summit"
    var route: String                  // "MXP → JFK"
}
```

| Presentation | Content |
| --- | --- |
| Lock Screen | Trip name and route, phase, countdown, gate in numeric.xl, StatusPill, impact line, "as of" time |
| Dynamic Island compact | Leading: plane symbol + gate; trailing: countdown |
| Dynamic Island minimal | Countdown ring |
| Dynamic Island expanded | Gate, countdown, impact, Navigate button (deep link) |

Updates come from the backend through ActivityKit push (`pushType: .token`). Keep the attributes struct in `PFLAYKit` so app and widget share it.

### 13.2 Widgets — V1

Home and Lock Screen widgets showing the next node, read from the App Group store. No personal data leaves the device.

### 13.3 Watch — V1 (§2: Watch in V1)

Next node via iCloud, critical-alert haptics only (Profile 04), complications from WidgetKit.

## 14. Backend access, offline and security

### 14.1 Backend — in progress

FastAPI with Postgres and Redis (ADR 0003); the contract is exported to `shared/api-contracts/openapi.json` (`make openapi`). The search and booking slice runs: `POST /v1/search`, `POST /v1/hotels/search` and `GET /v1/hotels/{id}`, the station directory, checkout sessions, bookings, webhooks and affiliate postbacks, with labelled sandbox partners for every mode (dev auth via `X-Dev-User` until Sign in with Apple). Booking hands the user to the partner's own checkout, so the app never collects card data; see [status-and-roadmap.md](status-and-roadmap.md#backend-srcbackend--search-booking-and-trip-domains). The trip domains run too ([ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md)): follow a segment by its identifiers only (`POST /v1/trips/segments`), read its live status and events (`/v1/live/...`, a labelled sandbox feed with `provider.mock = true` until a real provider is connected), turn events into incident candidates and an EU261 estimate (`/v1/incidents/...`), and parse a receipt's recognised text or fetch currency rates (`/v1/costs/...`; photos are read on the device with Vision and never uploaded). Until the app calls them, `Core/Networking` exposes protocols with a sample implementation, so swapping in the real client changes no views:

```swift
protocol LiveStatusService { func status(for segment: SegmentID) async throws -> SegmentStatus }
protocol SearchService { func search(_ query: SearchQuery) -> AsyncThrowingStream<Result, Error> }
```

| Backend domain | Client use | Phase |
| --- | --- | --- |
| `auth` | Exchange Sign in with Apple token for a session | MVP |
| `trips` | Follow segments by their identifiers only (no names, seats, prices or notes; no personal timeline), grouped by an opaque `trip_key`; deleted on request or 12 h after arrival | MVP (running) |
| `live_status` | Flight and rail status per followed service and typed events (gate, platform, delay, cancellation, diversion, belt); weather (WeatherKit), bag and ground status later | MVP (running, sandbox feed) |
| `incidents` | Incident candidates from status events (buffer rules stay on the device), EU261 estimate; nothing stored | MVP (running) |
| `costs` | Receipt fields from the text Vision recognised on the device, currency rates to convert on the device; nothing stored | MVP (running, sample rates) |
| `notifications` | APNs and Live Activity tokens | MVP |
| `search`, `hotels`, `stations`, `booking` | Normalized offers across partners (flights, hotels, trains, cars, events, art); hand-off to partner checkout, booking status back by webhook, postback or status API | V1 (running) |
| `stay_channel`, `wallet` | Stay relay, pass issuing | V1 |

Generate Swift types from `shared/api-contracts/openapi.json` with Apple's `swift-openapi-generator` (Proposed).

### 14.2 Offline-first (§2 MVP, §5.1)

- Show cached data immediately with an "as of 08:14" stamp; never block on the network.
- Writes go to the local store and an outbox; `pending` nodes show "Waiting to sync".
- Stay Channel messages wait in an outbox and send when back online.
- Emergency numbers and saved partner numbers dial offline; chat and FaceTime wait.
- Use `NWPathMonitor` for the offline banner.

### 14.3 Security

- Session token in the Keychain (`kSecAttrAccessibleAfterFirstUnlock`, shared access group).
- Document vault: CloudKit `encryptedValues` for numbers and scans; Face ID gate with `LAContext`; never list document numbers.
- Declared sections are private: device and CloudKit private DB only, shared only when the user attaches them to an insurer or partner desk.
- No card data stored (rewards check takes what the user types).
- No third-party analytics SDKs that receive personal data (§1: private by design).

## 15. Accessibility and localization

- Dynamic Type everywhere (text styles, `@ScaledMetric` for fixed sizes).
- Status = label + SF Symbol, never color alone.
- Touch targets ≥ 44 × 44 pt.
- Reduce Motion: springs → 0.2 s crossfades, no glow, no parallax, no pulsing; haptics stay.
- Increase Contrast: no glow, label.secondary at 85%.
- VoiceOver: combine card elements (`.accessibilityElement(children: .combine)`), alert announcements in three parts, the Journey graph exposed as a list of nodes with "trunk"/"branch" in the label.
- Localization: `Localizable.xcstrings` string catalog; currency through `FormatStyle.Currency` in the home currency; times in the place's time zone with UTC in tertiary text.

## 16. Build order

Agreed project order (CLAUDE.md): git init → FastAPI skeleton → wire web to the API → **wire iOS to the API with offline cache** → email import → real providers. The iOS steps below bring the app to web parity on sample data first, so wiring it to the API later only swaps data sources.

```mermaid
flowchart LR
  A[1 Store + models\nport from web] --> B[2 Journey Timeline\ngit-tree]
  B --> C[3 Command Center\nalerts, phase rail,\nfree time]
  C --> D[4 Cost + Incidents\nfrom nodes]
  D --> E[5 Events, Pack,\ndeclared sections,\nArchive]
  E --> F[6 Emergency line\n+ SOS everywhere]
  F --> G[7 Tests + widget\ntarget, Live Activity]
  G --> H[8 Sign in with Apple\n+ CloudKit sync]
  H --> I[9 API client\n+ offline cache]
```

1. **Store and models** (done for the timeline, AE-014 slice 1; phases, gaps, pack and declarations still to port). Add `Core/Store/TripStore.swift`, port the types in [§6](#6-data-model-in-swift), seed from sample data matching web `journey.ts`, move the gate simulation into the store, inject with `.environment`. Views stop reading `SampleData` directly.
2. **Journey Timeline** (done except the gestures, export and URL deep links listed in [§10.2](#102-journey-timeline--512--featuresjourney--partial)). New `Features/Journey/`; graph, filters, expanded node, time-cost rail, deep links, add-node long-press. Remove `Features/Timeline/` once it ships.
3. **Command Center.** Alert banner with lifecycle, phase rail, free time and gap cards, cards and vitals derived from nodes, Live and Dossier section links with live details.
4. **Cost and Incidents** derived from nodes; receipt scan writes expense nodes.
5. **Events, Pack, declared sections, Archive** with freeze at archive.
6. **Emergency line** sheet and SOS button on every tab root; demo never dials.
7. **Test targets and the widget target** with the Live Activity on sample data.
8. **Sign in with Apple and CloudKit** (needs the paid team, container, ADR 0005 for the sync choice).
9. **API client and offline cache** once the backend exists.

Each step updates [status-and-roadmap.md](status-and-roadmap.md) and adds a line to [../CHANGELOG.md](../CHANGELOG.md), per [../README.md](../README.md).

### Parity checklist (iOS vs web)

- [ ] Shared `TripStore`, all screens derive from nodes (store built; Journey, Cost, Incidents and the Command Center's gate, alert and cost card read it; Stay, Insights, Atlas, Explore, Wallet, Profile not yet)
- [ ] Journey Timeline git-tree with branches, filters, time-cost rail, deep links (built except `pflay://` URL deep links; screens open it with `JourneyView(focus:phase:)`)
- [x] Alert banner with acknowledge and expiry (one alert at a time; merging several into one banner comes later)
- [ ] Phase rail with blocked state and node counts
- [ ] Connections and free time with live layover timer
- [x] Cost dashboard and incident log from nodes
- [ ] Structured incidents (kind, severity, payer, impact, claim state, disposition), `.status` nodes for harmless gate changes, open incidents block a clean archive (model, `.status` gate node and `isOpenIncident` built; editing the claim state and the archive block are not)
- [ ] Flight status header with route and connections; live status cards also in a top status strip
- [ ] Stay Channel writes nodes (`origin: .stay`)
- [x] Journey Now line: add manual nodes with photo/video attachments; delete manual nodes with a reason
- [ ] Events (§5.16): event nodes, people as encounters, cash only when you paid, gap minutes leave time cost, delete retires people
- [ ] Pack inventory, declared sections, root node detail
- [ ] Archive three steps (with Events summary), frozen pricing
- [ ] Insights computed from trip history plus the live trip, with scope filters
- [ ] Atlas world map shaded by days, year filter on map, stats, heatmap and regions
- [ ] Explore flight preview minimap (great-circle route of the picked fare)
- [ ] Emergency line with nearest jail, SOS everywhere, never dials in demo
- [ ] Profile value of time writes `rates`; archived trips use `pricing`
- [ ] Boarding timer in the top status strip next to SOS
- [ ] Explore over the backend: one search per mode with partner status, shared filter bar, hotels merged per property with a hotel page, trains by station id with connections, Rent a car vs Ride now, Sandbox badges; checkout hand-off and return (§10.10)
- [ ] Bookings dashboard and detail; changed or cancelled bookings in the action queue; train bookings as trunk / status / incident nodes
- [ ] Services: Laundry, Food, Art, Gaming 21+ (per-visit age gate, help line), Connect 18+ (off by default, no exact location); each order an `expense` node with its `origin`
- [ ] Business sector (§5.17): business store, Business Journey, quarter planner, branches, budget with trip spend and Company / Personal per expense, operating matrix and wheel (navigation is an open question, below)

## 17. Testing, signing and release

**Tests (Proposed).** Add `PFLAYTests` with Swift Testing (`import Testing`) and `PFLAYUITests` with XCTest. First tests:

- `tripTotals`, `ledger`, `rate(for:)` (night window edges 21:59, 22:00, 06:59, 07:00), `timeCost` rounding, `isCash` exclusions.
- Gap `buffer`/`status` boundaries (buffer −1, 0, 44, 45; overnight; done).
- Deleting a non-manual node is refused; a deleted node leaves every total; deleting an event retires its encounter nodes.
- Event cash counts only when `payer == .you`; event minutes in a gap leave the live airside wait.
- Archived trip prices with frozen rates after `rates` change.
- Deep link parsing for every route in [§9.3](#93-deep-links--proposed).
- UI: launch → Trips → gate alert appears after 5 s → "On timeline" opens the gate node.

Every view keeps a `#Preview` with the sample store in dark mode.

**Signing.** Automatic signing with the team; register the App IDs, App Group, iCloud container and Pass Type IDs in the developer portal (no Merchant ID while payment stays with the partner).

**Release.**

1. Deploy the CloudKit schema from Development to Production in CloudKit Console.
2. Product → Archive → Distribute → App Store Connect → TestFlight.
3. App Privacy label: data linked to the user is limited to what the backend holds (account identifier, push token, search and booking data). Timeline data lives in the user's iCloud and is not collected by PFLAY.
4. Export compliance: standard encryption only (HTTPS, CloudKit) unless the vault adds custom cryptography.
5. App Store review notes: explain Sign in with Apple as the only sign-in and provide a demo trip.

Quality guardrails (§8): crash-free sessions ≥ 99.8%, push opt-out below 10%, App Store rating ≥ 4.7.

## 18. Rules that are not negotiable

- **Personal data never goes to PFLAY's servers, except bookings.** Timeline, documents, notes, encounters, expenses, pack and declarations live in the user's CloudKit private database (ADR 0002, §9). The client writes timeline nodes; the server never does. Bookings made through Explore are stored server-side with their travellers (ADR 0006).
- **Payment never touches PFLAY.** Checkout is always the partner's; no card fields, no `PKPaymentAuthorizationController` for partner bookings. PFLAY's fee is shown only as the partner reports it.
- **Sandbox offers are always labelled Sandbox.**
- **Gaming is adults-only behind a per-visit age gate,** takes no bets, links to no operator and always shows the help line. **Connect is 18+, off by default,** never shows hotel or exact location, makes no accuracy claim and only links to other dating apps.
- **The emergency line never dials or opens FaceTime in the demo.** Real calls go through the system Phone app only. Police and ambulance stay on the official number (§5.14).
- **Declared sections store what the user enters, nothing more.** No diagnosis, no dose suggestions, no permits or security clearance, no weapon instructions, modification or sourcing. A refused weapon must not stay on the packed list (§5.13).
- **Status is never color alone.** Always a label and an SF Symbol (§4).
- **Only one live element pulses at a time,** and live glow is only for real-time data (§4).
- **At most three alert haptics, at most one per 10 seconds** (§6).
- **Ask for permissions in context, never at launch** (§9).
- **Suggestions are actions already on the trip, never new bookings;** partner offers only when the buffer is safe (§5.15).
- **PFLAY never bills the time cost** and never mixes it into cash (§5.12).

## 19. Open questions

| Question | Blocks | Owner |
| --- | --- | --- |
| Sync layer: `CKSyncEngine` with explicit record types (recommended here) or SwiftData mirroring | Step 8; needs ADR 0005 | Founder + iOS |
| Final bundle IDs, App Group, iCloud container and merchant IDs | Capabilities | Founder (developer account) |
| Critical Alerts entitlement: apply to Apple or stay time-sensitive | Critical alert sound in silent mode (§6) | Founder |
| Per-country emergency number table (separate police, ambulance, fire) | Emergency line first row (§5.14) | Product |
| FinanceKit for in-trip spend (region-limited, needs Apple approval) | Automatic expense capture (§9) | Founder |
| CarPlay app category | V2 CarPlay (§9) | Founder with Apple |
| Swift 6 language mode and strict concurrency | Code quality; independent change | iOS |
| How the iOS session token and CloudKit identity map to one user on the backend | Sign in with Apple wiring | Backend + iOS |
| Where Services and Business live in a five-tab app (web has seven sectors) | Porting Services and Business | Founder |

Last reviewed: 2026-12-07
