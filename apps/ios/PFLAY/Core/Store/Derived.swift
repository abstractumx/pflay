import Foundation

// Derived figures every screen agrees on, ported from the bottom of web `apps/web/src/lib/store.tsx`.
// Free functions over the nodes so they give the same numbers as web and can be unit-tested.
// Every total skips deleted nodes. Prices come from `TripStore.pricing`, never `rates` directly.

enum TripType: String, Codable, CaseIterable, Sendable { case work = "Work", leisure = "Leisure" }

/// Value of time in EUR per hour (Profile §5.9).
struct Rates: Codable, Hashable, Sendable {
    var work: Double
    var leisure: Double
    var night: Double
    func rate(for type: TripType) -> Double { type == .work ? work : leisure }
}

struct Ledger: Hashable, Sendable {
    struct Line: Hashable, Sendable, Identifiable {
        var nodeId: String? // nil = the live airside wait
        var label: String
        var minutes: Int
        var rate: Double
        var cost: Int
        var id: String { nodeId ?? "live" }
    }
    var time: Int    // EUR, non-cash, never billed
    var cash: Double // EUR, in-trip spend
    var waitMin: Int
    var lines: [Line]
}

/// Totals and rates frozen when the trip is archived (§5.13).
struct Frozen: Hashable, Sendable {
    var time: Int
    var cash: Double
    var waitMin: Int
    var rates: Rates
    var tripType: TripType
}

struct TripTotals { var spent: Double; var delta: Double; var variance: Double; var incidents: [JourneyNode] }

func tripTotals(_ all: [JourneyNode], estimate: Double) -> TripTotals {
    let nodes = all.filter { !$0.isDeleted }
    let spent = nodes.reduce(0) { $0 + ($1.amount ?? 0) }
    let delta = nodes.reduce(0) { $0 + ($1.cost ?? 0) }
    return TripTotals(spent: spent, delta: delta, variance: (spent - estimate) / estimate,
                      incidents: nodes.filter { $0.type == .incident })
}

/// Night rate applies 22:00–07:00 in the node's local time.
func isNight(_ node: JourneyNode) -> Bool {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = node.zone
    let h = cal.component(.hour, from: node.at)
    return h >= 22 || h < 7
}

func rateFor(_ node: JourneyNode, rates: Rates, tripType: TripType) -> Double {
    if let o = node.rateOverride { return o }
    return isNight(node) ? rates.night : rates.rate(for: tripType)
}

/// Rounded like web `Math.round` (half away from zero for positive values).
func timeCost(minutes: Int, rate: Double) -> Int { Int((Double(minutes) * rate / 60).rounded()) }

/// Cash = in-trip spend on the cost dashboard (food, water, transport, fees, incident spend), not booked fares.
func isCash(_ n: JourneyNode) -> Bool {
    !n.isDeleted && n.state == .done && (n.amount ?? 0) > 0 && n.category != .flight && n.category != .hotel
}

func isConsumption(_ n: JourneyNode) -> Bool { n.category == .food }

/// Minutes inside events that used a free-time gap (§5.16): not time cost.
func eventMinutesInGap(_ nodes: [JourneyNode], gapId: String) -> Int {
    nodes.filter { !$0.isDeleted && $0.event?.gapId == gapId }.reduce(0) { $0 + ($1.event?.minutes ?? 0) }
}

/// One line per done, non-deleted node with a wait, plus the live airside wait (gap g1) at the trip-type rate,
/// minus the minutes of events that used that gap. Time and cash stay apart; PFLAY never bills time.
func ledger(_ nodes: [JourneyNode], rates: Rates, tripType: TripType, liveWaitMin: Int) -> Ledger {
    var lines: [Ledger.Line] = nodes
        .filter { ($0.waitMin ?? 0) > 0 && $0.state == .done && !$0.isDeleted }
        .map { n in
            let rate = rateFor(n, rates: rates, tripType: tripType)
            return .init(nodeId: n.id, label: n.title, minutes: n.waitMin!, rate: rate, cost: timeCost(minutes: n.waitMin!, rate: rate))
        }
    let liveRate = rates.rate(for: tripType)
    let used = eventMinutesInGap(nodes, gapId: "g1")
    let wait = max(0, liveWaitMin - used)
    if wait > 0 {
        let since = Schedule.securityCleared.hhmm(in: Schedule.milan)
        lines.append(.init(nodeId: nil, label: "Airside wait since \(since) (live)" + (used > 0 ? " − \(used) min in events" : ""),
                           minutes: wait, rate: liveRate, cost: timeCost(minutes: wait, rate: liveRate)))
    }
    let cash = nodes.filter(isCash).reduce(0) { $0 + ($1.amount ?? 0) }
    return Ledger(time: lines.reduce(0) { $0 + $1.cost }, cash: cash, waitMin: lines.reduce(0) { $0 + $1.minutes }, lines: lines)
}

/// Incidents: cash stays cash; time is minutes × the node's rate (frozen once archived), never billed.
struct IncidentTotals { var cash: Double; var time: Int; var minutes: Int; var open: Int }

func incidentTotals(_ all: [JourneyNode], rates: Rates, tripType: TripType) -> IncidentTotals {
    let list = all.filter { $0.type == .incident && !$0.isDeleted }
    return IncidentTotals(
        cash: list.reduce(0) { $0 + ($1.amount ?? 0) },
        time: list.reduce(0) { $0 + timeCost(minutes: $1.waitMin ?? 0, rate: rateFor($1, rates: rates, tripType: tripType)) },
        minutes: list.reduce(0) { $0 + ($1.waitMin ?? 0) },
        open: list.filter(isOpenIncident).count)
}

// MARK: - Formatting shared by the trip screens

/// Whole euros (or cents), like web `euro()`, in the device's locale so it matches `.currency(code:)` elsewhere.
func euro(_ value: Double, cents: Bool = false) -> String {
    value.formatted(.currency(code: "EUR").precision(.fractionLength(cents ? 2 : 0)))
}

/// Signed percentage with one decimal, like web `percent()`.
func percent(_ value: Double) -> String {
    value.formatted(.percent.precision(.fractionLength(1)).sign(strategy: .always()))
}

func initials(_ name: String) -> String { name.split(separator: " ").compactMap(\.first).map(String.init).joined() }
