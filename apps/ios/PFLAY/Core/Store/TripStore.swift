import Foundation
import Observation

// One trip store: the Journey Timeline's nodes are the single record every screen reads from and writes to.
// Ported from web `apps/web/src/lib/store.tsx`. Spec: §5.12, guide §5.1 (ADR 0004).
// State is in memory: relaunching resets it, exactly like a web reload.

/// A live alert shown on the Command Center. It leaves when the traveller acts on it or when it goes stale.
struct TripAlert: Identifiable, Hashable, Sendable {
    enum Level: String, Sendable { case watch, critical }
    var id: String
    var title: String
    var text: String
    var node: String? // the timeline node it opens
    var level: Level
    var expiresAt: Date
}

/// Declared sections review (§5.13). Only the review state lives here for now; the Pack slice adds the rest.
enum DeclaredSection: String, CaseIterable, Sendable { case medical, kids, pets, weapons }
enum DeclarationReview: String, Sendable { case unreviewed, reviewed, none }

@MainActor @Observable
final class TripStore {
    /// The record. Read `nodes`, which also applies the root node's live detail.
    private var records: [JourneyNode]
    private(set) var gate = "B38"
    private(set) var alerts: [TripAlert] = []
    var review: [DeclaredSection: DeclarationReview] = [.medical: .reviewed, .kids: .none, .pets: .none, .weapons: .none]
    var archived = false
    private(set) var frozen: Frozen?
    var rates = Rates(work: 60, leisure: 25, night: 80) // Profile §5.9, EUR/h
    var tripType: TripType = .work
    let currentPhase: PhaseID = .preflight
    let estimate = SampleData.estimate
    let branches = SampleData.branches

    /// Real time the trip clock started. The trip clock reads `Schedule.now` (11:42 Milan) at this instant.
    let mountedAt: Date
    @ObservationIgnored private var counter = 0
    @ObservationIgnored private var simulation: Task<Void, Never>?

    init(nodes: [JourneyNode] = SampleData.journey, simulateLive: Bool = true) {
        records = nodes
        mountedAt = Date()
        if simulateLive {
            simulation = Task { [weak self] in
                try? await Task.sleep(for: .seconds(5))
                self?.applyGateChange()
            }
        }
    }

    // MARK: Reading

    /// The nodes, with the root node reflecting the declared sections (web: the store's `view`).
    var nodes: [JourneyNode] {
        let reviewed = review.values.filter { $0 != .unreviewed }.count
        return records.map { n in
            guard n.id == "n0" else { return n }
            var root = n
            root.detail = "Root node · 3 bags · 19 items · 4 high-value · declared sections \(reviewed)/\(DeclaredSection.allCases.count) reviewed"
            return root
        }
    }

    /// The trip clock: 11:42 Milan when the store was created, running in real time.
    func clockNow(_ real: Date = Date()) -> Date { Schedule.now.addingTimeInterval(real.timeIntervalSince(mountedAt)) }

    /// Live airside wait in minutes since security (09:48), counting from the store's creation.
    func liveWait(_ real: Date = Date()) -> Int {
        Schedule.airsideWaitMinutes + max(0, Int(real.timeIntervalSince(mountedAt) / 60))
    }

    /// The rates that price this trip: frozen once archived (§5.12 Archive rule).
    var pricing: (rates: Rates, tripType: TripType) {
        if archived, let frozen { return (frozen.rates, frozen.tripType) }
        return (rates, tripType)
    }

    func freeze(_ f: Frozen) { frozen = f }

    // MARK: Writing

    /// Adds an event, stamped with the trip clock unless `at` is given, and records the screen that wrote it.
    /// Chronological: before the first later node, never after the first upcoming one. An upcoming node goes before
    /// the first upcoming node of a later phase.
    @discardableResult
    func addNode(_ n: NewNode, origin: Origin) -> String {
        counter += 1
        let id = "x\(counter)"
        let node = JourneyNode(
            id: id, at: n.at ?? clockNow(), timeZone: n.timeZone ?? Schedule.milan.identifier, type: n.type, title: n.title,
            detail: n.detail, place: n.place, coords: n.coords, cost: n.cost, amount: n.amount, category: n.category,
            phase: n.phase ?? currentPhase, origin: origin.rawValue, waitMin: n.waitMin, manual: n.manual,
            attachments: n.attachments, event: n.event, incident: n.incident, source: n.source, lane: n.lane, state: n.state,
            links: n.links, person: n.person, pending: n.pending)
        let index: Int?
        if node.state == .upcoming {
            index = records.firstIndex { $0.state == .upcoming && $0.phase.order > node.phase.order }
        } else {
            index = records.firstIndex { $0.state == .upcoming || $0.at > node.at }
        }
        records.insert(node, at: index ?? records.endIndex)
        return id
    }

    func updateNode(_ id: String, _ patch: (inout JourneyNode) -> Void) {
        guard let i = records.firstIndex(where: { $0.id == id }) else { return }
        patch(&records[i])
    }

    /// Only manual nodes can be deleted. The node stays as a struck-through trace (when and why) and leaves every
    /// total; an event's people go with it, also as traces.
    func deleteNode(_ id: String, reason: String) {
        guard !archived, let target = records.first(where: { $0.id == id && $0.manual && !$0.isDeleted }) else { return }
        let at = clockNow()
        for i in records.indices {
            if records[i].id == id {
                records[i].deleted = .init(at: at, reason: reason)
            } else if target.event != nil, records[i].parentEvent == id, !records[i].isDeleted {
                records[i].deleted = .init(at: at, reason: "Event deleted: \(reason)")
            }
        }
    }

    func clearAlert(_ id: String) { alerts.removeAll { $0.id == id } }

    // MARK: Live simulation (once, here, so every screen sees it)

    /// Five seconds after launch the gate moves B38 → B42. A gate change is a status change on the flight unless it
    /// hurt (`gateChangeQualifies`): buffer under 45 min, missed bag or cash spent.
    private func applyGateChange() {
        guard gate == "B38", let i = records.firstIndex(where: { $0.id == "n11" }) else { return }
        let from = Schedule.gate("B38"), to = Schedule.gate("B42")
        let bufferAfter = Schedule.boardingInMinutes - Schedule.gateCutoffMin - to.walkMin
        let promoted = gateChangeQualifies(bufferMin: bufferAfter)
        Haptics.warning()
        gate = "B42"
        let extra = to.distanceM - from.distanceM
        var node = JourneyNode(
            id: "gate", at: Schedule.local("11:41"), timeZone: Schedule.milan.identifier, type: promoted ? .incident : .status,
            title: "Gate B38 → B42",
            detail: "Status change · +\(extra) m walk · boarding time unchanged · buffer \(bufferAfter) min",
            place: "Malpensa T1 airside", coords: "45.6318N 008.7262E", phase: .preflight, statusOf: "n12",
            source: "Cirium", state: .done, links: [.wallet])
        if promoted { node.incident = incidentOf(.delay, impact: .tight) }
        records[i].detail = "Gate B42 · group 2 · seat 4A"
        records[i].place = "Gate B42"
        records.insert(node, at: i)
        raise(TripAlert(id: "gate", title: "Gate changed",
                        text: "Gate reassigned B38 → B42 · +\(extra) m · boarding time unchanged",
                        node: "gate", level: .watch, expiresAt: Date().addingTimeInterval(120)))
    }

    /// A gate change is news for about two minutes, then the gate card carries it.
    private func raise(_ alert: TripAlert) {
        alerts.append(alert)
        let id = alert.id, delay = max(0, alert.expiresAt.timeIntervalSinceNow)
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(delay))
            self?.clearAlert(id)
        }
    }
}
