import SwiftUI

// Incident log: things that changed cost, time, inventory or safety. Spec: product doc §5.7.
// Every row is a Journey Timeline node; cash flows into the cost dashboard and minutes into the time ledger.
// Same as web: apps/web/src/app/trips/incidents/IncidentLog.tsx (the report form and claim workflow come next).
struct IncidentLogView: View {
    @Environment(TripStore.self) private var store

    var body: some View {
        let p = store.pricing
        let totals = incidentTotals(store.nodes, rates: p.rates, tripType: p.tripType)
        let incidents = store.nodes.filter { $0.type == .incident }.reversed() // includes deleted traces
        let statuses = store.nodes.filter { $0.type == .status }.reversed()
        List {
            Section {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: Space.s3) {
                    JourneyFigure(label: "Cash", value: euro(totals.cash), sub: "stays cash · on the cost dashboard")
                    JourneyFigure(label: "Time · non-cash", value: euro(Double(totals.time)),
                                  sub: "\(totals.minutes) min × \(euro(p.rates.rate(for: p.tripType)))/h", tint: .aeWatch)
                    JourneyFigure(label: "Awareness", value: euro(totals.cash + Double(totals.time)), sub: "cash + time · never billed")
                    VStack(alignment: .leading, spacing: 2) {
                        Text("OPEN").font(.aeCaption).tracking(0.6).foregroundStyle(.secondary)
                        StatusPill(status: totals.open > 0 ? .critical : .onTime,
                                   text: totals.open > 0 ? "\(totals.open) open" : "All resolved")
                        Text(totals.open > 0 ? "blocks a clean archive" : "clean archive possible")
                            .font(.caption2).foregroundStyle(.tertiary)
                    }
                    .accessibilityElement(children: .combine)
                }
                .padding(.vertical, Space.s1)
            }
            Section("Incidents · newest first") {
                if incidents.isEmpty {
                    Text("Clean run. No incidents logged.").foregroundStyle(.secondary)
                }
                ForEach(incidents) { node in
                    NavigationLink {
                        JourneyView(focus: node.id)
                    } label: {
                        IncidentRow(node: node)
                    }
                }
            }
            Section {
                ForEach(statuses) { node in
                    NavigationLink {
                        JourneyView(focus: node.statusOf ?? node.id)
                    } label: {
                        HStack(alignment: .firstTextBaseline, spacing: Space.s3) {
                            Text(node.localTime).font(.aeFootnote.monospacedDigit()).foregroundStyle(.secondary)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(node.title)
                                Text(node.detail).font(.aeFootnote).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(node.source).font(.caption2).foregroundStyle(.tertiary)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                if statuses.isEmpty { Text("No status changes.").foregroundStyle(.secondary) }
            } header: {
                Text("Not incidents · status history")
            } footer: {
                Text("Gate and platform changes stay on the flight as status. They become incidents only if the buffer goes tight, a bag misses, or money is spent.")
            }
        }
        .navigationTitle("Incidents")
    }
}

private struct IncidentRow: View {
    let node: JourneyNode
    @Environment(TripStore.self) private var store

    var body: some View {
        let p = store.pricing
        let rate = rateFor(node, rates: p.rates, tripType: p.tripType)
        let minutes = node.waitMin ?? 0
        VStack(alignment: .leading, spacing: Space.s2) {
            Text(node.title)
                .font(.aeHeadline)
                .strikethrough(node.isDeleted, color: .aeCritical)
            FlowLayout(spacing: Space.s1) {
                if let i = node.incident {
                    StatusPill(status: i.severity.status, text: "\(i.kind.rawValue) · \(i.severity.rawValue)")
                    StatusPill(status: i.impact.status, text: "Impact \(i.impact.rawValue)")
                    StatusPill(status: i.state == .resolved ? .onTime : .info,
                               text: i.state == .resolved ? "Resolved · \(i.disposition?.rawValue ?? "")" : i.state.rawValue)
                }
                if let d = node.deleted { StatusPill(status: .critical, text: "Deleted \(d.at.hhmm(in: node.zone))") }
            }
            if let d = node.deleted {
                Text("Reason: \(d.reason) · left every total").font(.aeFootnote).foregroundStyle(Color.aeCritical)
            }
            Text("\(node.place) · \(node.detail)").font(.aeFootnote).foregroundStyle(.secondary)
            HStack(spacing: Space.s4) {
                Text("Cash \(euro(node.amount ?? 0))").font(.aeFootnote.monospacedDigit())
                Text("Time \(euro(Double(timeCost(minutes: minutes, rate: rate)))) · \(minutes) min × \(euro(rate))/h")
                    .font(.aeFootnote.monospacedDigit()).foregroundStyle(minutes > 0 ? Color.aeWatch : .secondary)
            }
            Text("\(node.lane == .branch ? "Branch · \(node.branch ?? "detour")" : "Trunk") · \(node.localTime) · \(node.source) · payer \(node.incident?.payer.rawValue ?? "Unknown")")
                .font(.caption2).foregroundStyle(.tertiary)
        }
        .padding(.vertical, Space.s1)
        .opacity(node.isDeleted ? 0.7 : 1)
        .accessibilityElement(children: .combine)
    }
}
