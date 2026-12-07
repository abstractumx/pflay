import Foundation

// Journey Timeline model. Spec: product doc §5.12, §5.7 (incidents), §5.16 (events).
// Field names and raw values match web `apps/web/src/lib/journey.ts`, so the CloudKit record and the
// OpenAPI contract use the same names on both clients. Web keeps `time`/`utc` as strings; iOS keeps the
// instant (`at`) plus the place's IANA time zone and formats both at display time.

enum NodeType: String, Codable, CaseIterable, Sendable {
    case transit, stay, incident, encounter, expense, note, milestone, event
    case status // a status change (gate, platform) that did not hurt; not an incident

    var label: String {
        switch self {
        case .transit: "Transit"
        case .stay: "Stay"
        case .incident: "Incident"
        case .encounter: "Encounter"
        case .expense: "Expense"
        case .note: "Note"
        case .milestone: "Milestone"
        case .event: "Event"
        case .status: "Status"
        }
    }
}

enum AppleLink: String, Codable, CaseIterable, Sendable {
    case wallet = "Wallet", calendar = "Calendar", contacts = "Contacts", photos = "Photos",
         maps = "Maps", weather = "Weather", reminders = "Reminders", applePay = "Apple Pay"

    var symbol: String {
        switch self {
        case .wallet: "wallet.pass"
        case .calendar: "calendar"
        case .contacts: "person.crop.circle"
        case .photos: "photo"
        case .maps: "map"
        case .weather: "cloud.sun"
        case .reminders: "checklist"
        case .applePay: "creditcard"
        }
    }
}

enum PhaseID: String, Codable, CaseIterable, Sendable {
    case plan, pack, preflight, flight, arrival, ontrip, prereturn
    case returnLeg = "return"
    case close

    var name: String {
        switch self {
        case .plan: "Plan"
        case .pack: "Pack"
        case .preflight: "Pre-flight"
        case .flight: "Flight"
        case .arrival: "Arrival"
        case .ontrip: "On trip"
        case .prereturn: "Pre-return"
        case .returnLeg: "Return"
        case .close: "Close"
        }
    }

    var order: Int { Self.allCases.firstIndex(of: self) ?? 0 }
}

enum CostCategory: String, Codable, CaseIterable, Sendable {
    case flight = "Flight", hotel = "Hotel", food = "Food", transport = "Transport", unexpected = "Unexpected",
         activities = "Activities", services = "Services", trains = "Trains", art = "Art"
}

/// The screen that wrote a node. Raw values are the web routes, so `origin` reads the same on both clients.
enum Origin: String, Codable, CaseIterable, Sendable {
    case journey = "/trips/journey", cost = "/trips/cost", incidents = "/trips/incidents", stay = "/trips/stay",
         pack = "/trips/pack", events = "/trips/events", emergency = "/trips/emergency", archive = "/trips/archive"

    var name: String {
        switch self {
        case .journey: "Journey timeline"
        case .cost: "Cost dashboard"
        case .incidents: "Incident log"
        case .stay: "Stay channel"
        case .pack: "Pack inventory"
        case .events: "Events"
        case .emergency: "Emergency line"
        case .archive: "Archive"
        }
    }
}

// MARK: - Incidents (§5.7)

/// Something that changed cost, time, inventory or safety. Lives on a node with `type == .incident`.
struct IncidentInfo: Codable, Hashable, Sendable {
    enum Kind: String, Codable, CaseIterable, Sendable {
        case delay = "Delay", cancellation = "Cancellation", missedConnection = "Missed connection", bag = "Bag",
             medical = "Medical", theft = "Theft", refusal = "Refusal at security", other = "Other"
    }
    enum Severity: String, Codable, CaseIterable, Sendable { case low = "Low", medium = "Medium", high = "High", critical = "Critical" }
    enum Payer: String, Codable, CaseIterable, Sendable { case traveller = "Traveller", airline = "Airline", insurer = "Insurer", unknown = "Unknown" }
    /// Impact on the next phase.
    enum Impact: String, Codable, CaseIterable, Sendable { case safe = "Safe", tight = "Tight", blocked = "Blocked" }
    enum State: String, Codable, CaseIterable, Sendable {
        case open = "Open", needsDocument = "Needs document", claimDrafted = "Claim drafted",
             withInsurer = "With insurer", resolved = "Resolved"
    }
    enum Disposition: String, Codable, CaseIterable, Sendable {
        case refunded = "Refunded", claimed = "Claimed", absorbed = "Absorbed", falseAlarm = "False alarm"
    }

    var kind: Kind
    var severity: Severity
    var payer: Payer = .unknown
    var impact: Impact = .safe
    var state: State = .open
    var disposition: Disposition? // required once resolved
    var pinned = false            // pinned to the Emergency line
    var packDiff = false          // pack diff attached to the claim

    /// Web `defaultSeverity`.
    static func defaultSeverity(_ kind: Kind, _ impact: Impact) -> Severity {
        if impact == .blocked { return .critical }
        switch kind {
        case .medical, .theft, .refusal, .missedConnection, .cancellation: return .high
        case .delay, .bag: return impact == .tight ? .high : .medium
        case .other: return .low
        }
    }
}

/// Web `incidentOf`: severity from kind and impact, payer Unknown, state Open unless given.
func incidentOf(_ kind: IncidentInfo.Kind, impact: IncidentInfo.Impact = .safe, payer: IncidentInfo.Payer = .unknown,
                state: IncidentInfo.State = .open, packDiff: Bool = false) -> IncidentInfo {
    IncidentInfo(kind: kind, severity: IncidentInfo.defaultSeverity(kind, impact), payer: payer, impact: impact,
                 state: state, packDiff: packDiff)
}

/// The Emergency line shows only medical or safety incidents, or ones the user pinned.
func isSafetyIncident(_ n: JourneyNode) -> Bool {
    guard let i = n.incident else { return false }
    return i.kind == .medical || i.kind == .theft || i.pinned
}

/// Not deleted and not resolved: blocks a clean archive and feeds the action queue.
func isOpenIncident(_ n: JourneyNode) -> Bool {
    n.type == .incident && n.deleted == nil && n.incident?.state != .resolved
}

/// A gate or platform change is an incident only if it hurt: tight buffer, a missed bag, or money spent.
func gateChangeQualifies(bufferMin: Int, missedBag: Bool = false, cash: Double = 0) -> Bool {
    bufferMin < 45 || missedBag || cash > 0
}

// MARK: - Events (§5.16)

/// What the traveller did between phases. Lives on a node with `type == .event` and `manual == true`.
struct EventInfo: Codable, Hashable, Sendable {
    enum Kind: String, Codable, CaseIterable, Sendable {
        case social = "Social meeting", cinema = "Cinema", sport = "Sport", relax = "Relax", gym = "Gym",
             club = "Club", restaurant = "Restaurant", museum = "Museum", show = "Show", tour = "Tour", custom = "Custom"
    }
    enum Payer: String, Codable, Sendable { case you = "You", partner = "Partner" }

    var kind: Kind
    var custom: String?   // name of a Custom event
    var start: Date       // events record what already happened: start <= now
    var end: Date
    var people: [String]  // each also becomes an encounter node with parentEvent
    var payer: Payer
    var payerName: String?
    var recorded: Double? // amount on the bill; your cash only when payer == .you
    var planned: Bool     // planned vs extra
    var gapId: String?    // free-time gap used: its minutes leave the time cost
    var receipt: Bool

    var name: String { kind == .custom ? (custom ?? "Custom") : kind.rawValue }
    var minutes: Int { max(0, Int(end.timeIntervalSince(start) / 60)) }
}

// MARK: - Node

struct JourneyNode: Identifiable, Codable, Hashable, Sendable {
    enum Lane: Int, Codable, Sendable { case trunk = 0, branch = 1 }
    enum State: String, Codable, Sendable { case done, upcoming }

    struct Deletion: Codable, Hashable, Sendable { var at: Date; var reason: String }
    /// A photo or video the traveller attached. `asset` is a local file URL until CloudKit stores it as a CKAsset.
    struct Attachment: Codable, Hashable, Sendable, Identifiable {
        enum Kind: String, Codable, Sendable { case photo, video }
        var id: String
        var kind: Kind
        var name: String
        var asset: String
        var size: Int
    }
    struct Media: Codable, Hashable, Sendable {
        enum Kind: String, Codable, Sendable { case photo, voice }
        var kind: Kind
        var label: String
        var duration: String?
    }
    struct Person: Codable, Hashable, Sendable { var name: String; var role: String; var context: String }

    var id: String
    var at: Date                 // instant; shown as local time in `timeZone` + UTC
    var timeZone: String         // IANA id of the place, e.g. "Europe/Rome"
    var type: NodeType
    var title: String
    var detail: String
    var place: String
    var coords: String
    var weather: String? = nil
    var cost: Double? = nil      // delta vs plan, EUR (branch totals, debrief)
    var amount: Double? = nil    // actual spend, EUR (cost dashboard)
    var category: CostCategory? = nil
    var phase: PhaseID
    var origin: String? = nil    // web route that wrote it (`Origin.rawValue`), when not from the plan
    var waitMin: Int? = nil      // elapsed wait or delay (time cost, non-cash)
    var manual = false           // added by the traveller: only these can be deleted
    var deleted: Deletion? = nil // stays as a trace, leaves every total
    var attachments: [Attachment] = []
    var event: EventInfo? = nil
    var incident: IncidentInfo? = nil
    var statusOf: String? = nil  // on .status nodes: the node whose status changed
    var parentEvent: String? = nil
    var rateOverride: Double? = nil // EUR/h for this node only
    var companyPaid: Bool? = nil // business trip: false = personal; unset = company (web Business view, not on iOS yet)
    var chargeTo: String? = nil  // business trip: branch charged; unset = the trip's branch
    var source: String
    var lane: Lane = .trunk
    var branch: String? = nil
    var fork = false             // a branch leaves the trunk here
    var merge = false            // the branch rejoins here
    var state: State
    var links: [AppleLink] = []
    var media: Media? = nil
    var person: Person? = nil
    var pending: Bool? = nil     // nil = from the plan; true = not yet in iCloud ("Waiting to sync")

    var zone: TimeZone { TimeZone(identifier: timeZone) ?? .current }
    /// "08:52", in the place's local time.
    var localTime: String { at.hhmm(in: zone) }
    /// "06:52Z".
    var utcTime: String { at.hhmm(in: .gmt) + "Z" }
    var isDeleted: Bool { deleted != nil }
}

/// A deviation from the plan, drawn as lane 1 between a fork and a merge.
struct Branch: Identifiable, Codable, Hashable, Sendable {
    enum Status: String, Codable, Sendable { case merged, open }
    var id: String
    var name: String  // named after its cause
    var cause: String
    var status: Status
    var cost: Double
    var minutes: Int
}

/// What a screen passes to `TripStore.addNode`: a node without id, origin or (optionally) time.
/// Mirrors web `NewNode`; `at` defaults to the trip clock's now, `state` to done, `phase` to the current phase.
struct NewNode {
    var type: NodeType
    var title: String
    var detail: String
    var place: String
    var coords: String = "—"
    var source: String
    var at: Date? = nil
    var timeZone: String? = nil
    var phase: PhaseID? = nil
    var state: JourneyNode.State = .done
    var lane: JourneyNode.Lane = .trunk
    var cost: Double? = nil
    var amount: Double? = nil
    var category: CostCategory? = nil
    var waitMin: Int? = nil
    var manual = false
    var pending: Bool? = nil
    var attachments: [JourneyNode.Attachment] = []
    var links: [AppleLink] = []
    var incident: IncidentInfo? = nil
    var event: EventInfo? = nil
    var person: JourneyNode.Person? = nil
}

extension Date {
    /// 24-hour "HH:mm" in the given zone, independent of the device locale.
    func hhmm(in zone: TimeZone) -> String {
        formatted(.verbatim("\(hour: .twoDigits(clock: .twentyFourHour, hourCycle: .zeroBased)):\(minute: .twoDigits)",
                            locale: Locale(identifier: "en_US_POSIX"), timeZone: zone, calendar: Calendar(identifier: .gregorian)))
    }
}
