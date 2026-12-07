import SwiftUI

// Cost dashboard: every amount on the Journey Timeline. Spec: product doc §5.6.
// Same as web: apps/web/src/app/trips/cost/CostDashboard.tsx (without the Personal / Business view, not on iOS yet).
struct CostDashboardView: View {
    @Environment(TripStore.self) private var store

    private var spend: [JourneyNode] { store.nodes.filter { !$0.isDeleted && ($0.amount ?? 0) > 0 } }

    private func total(_ category: CostCategory) -> Double {
        spend.filter { $0.category == category }.reduce(0) { $0 + ($1.amount ?? 0) }
    }

    var body: some View {
        let totals = tripTotals(store.nodes, estimate: store.estimate)
        let p = store.pricing
        let incidents = incidentTotals(store.nodes, rates: p.rates, tripType: p.tripType)
        List {
            Section {
                CostMeter(estimate: store.estimate, actual: totals.spent,
                          segments: CostCategory.allCases.map { ($0.rawValue, total($0), $0.color) })
                    .padding(.vertical, Space.s2)
            } footer: {
                Text("Whole trip, from the Journey Timeline · sample data")
            }
            Section {
                TimelineView(.periodic(from: .now, by: 30)) { context in
                    let time = ledger(store.nodes, rates: p.rates, tripType: p.tripType, liveWaitMin: store.liveWait(context.date)).time
                    HStack {
                        Label("Time cost · non-cash", systemImage: "timer").foregroundStyle(Color.aeWatch)
                        Spacer()
                        Text(euro(Double(time))).font(.aeNumericM).foregroundStyle(Color.aeWatch)
                    }
                    .accessibilityElement(children: .combine)
                }
                NavigationLink {
                    IncidentLogView()
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Label("Incidents", systemImage: "exclamationmark.bubble")
                        Text("cash \(euro(incidents.cash)) · time \(euro(Double(incidents.time))) (\(incidents.minutes) min, non-cash) · \(incidents.open) open")
                            .font(.aeFootnote).foregroundStyle(.secondary)
                    }
                }
            } footer: {
                Text("Time cost is not included in these totals. PFLAY never bills time.")
            }
            Section("By category") {
                ForEach(CostCategory.allCases, id: \.self) { category in
                    HStack {
                        Label(category.rawValue, systemImage: category.symbol)
                            .foregroundStyle(category.color)
                        Spacer()
                        Text(total(category), format: .currency(code: "EUR"))
                            .font(.aeNumericM)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            Section("Spend · newest first") {
                ForEach(spend.reversed()) { node in
                    NavigationLink {
                        JourneyView(focus: node.id)
                    } label: {
                        HStack {
                            Image(systemName: (node.category ?? .unexpected).symbol)
                                .foregroundStyle((node.category ?? .unexpected).color)
                                .frame(width: 24)
                            VStack(alignment: .leading) {
                                Text(node.title)
                                Text("\(node.localTime) · \(node.state == .upcoming ? "booked, not yet used" : node.source)")
                                    .font(.aeFootnote).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(node.amount ?? 0, format: .currency(code: "EUR")).font(.aeNumericM)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
        .navigationTitle("Cost")
        .toolbar {
            Button {
                Haptics.light()
                store.addNode(NewNode(type: .expense, title: "Scanned receipt · Café", detail: "Parsed from receipt photo · VAT 10%",
                                      place: "Lounge Pergolesi", coords: "45.6309N 008.7290E", source: "Receipt scan",
                                      cost: 14.5, amount: 14.5, category: .food, links: [.photos]),
                              origin: .cost)
            } label: {
                Label("Scan receipt", systemImage: "doc.viewfinder")
            }
        }
    }
}
