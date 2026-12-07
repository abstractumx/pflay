import SwiftUI

// Time-cost ledger (§5.12): two running totals, never mixed. Time is non-cash and never billed; cash is the in-trip
// spend on the cost dashboard. Same as web `TimeRail` in JourneyTimeline.tsx (a left rail there, a card on iPhone).
struct TimeLedgerCard: View {
    @Environment(TripStore.self) private var store
    @State private var showLines = false

    var body: some View {
        @Bindable var store = store
        TimelineView(.periodic(from: .now, by: 30)) { context in
            let p = store.pricing
            let frozen = store.archived ? store.frozen : nil
            let doneWait = store.nodes.filter { $0.state == .done }.reduce(0) { $0 + ($1.waitMin ?? 0) }
            // Once archived, the live airside wait stops at its frozen length.
            let live = ledger(store.nodes, rates: p.rates, tripType: p.tripType,
                              liveWaitMin: frozen.map { $0.waitMin - doneWait } ?? store.liveWait(context.date))
            let time = frozen?.time ?? live.time
            let cash = frozen?.cash ?? live.cash
            let waitMin = frozen?.waitMin ?? live.waitMin

            VStack(alignment: .leading, spacing: Space.s3) {
                Label("Time cost ledger", systemImage: "timer").font(.aeCaption).foregroundStyle(.secondary)
                HStack(alignment: .top, spacing: Space.s3) {
                    figure("Time", euro(Double(time)), "non-cash · \(waitMin) min of wait and delay", tint: .aeWatch)
                    figure("Cash", euro(cash), "in-trip spend · cost dashboard")
                    figure("Together", euro(Double(time) + cash), "awareness, not a charge")
                }
                Text("Time and cash stay apart. PFLAY never bills time.").font(.caption2).foregroundStyle(.tertiary)
                if store.archived {
                    Label("Frozen at archive · later rate changes do not apply", systemImage: "lock.fill")
                        .font(.caption2).foregroundStyle(.tertiary)
                } else {
                    Picker("Trip type picks the rate", selection: $store.tripType) {
                        ForEach(TripType.allCases, id: \.self) { Text($0.rawValue) }
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: store.tripType) { Haptics.selection() }
                    Text("\(euro(p.rates.rate(for: p.tripType)))/h · night 22–07 \(euro(p.rates.night))/h · rates from Profile")
                        .font(.caption2.monospacedDigit()).foregroundStyle(.tertiary)
                }
                DisclosureGroup(isExpanded: $showLines) {
                    VStack(alignment: .leading, spacing: Space.s2) {
                        ForEach(live.lines) { l in
                            VStack(alignment: .leading, spacing: 1) {
                                Text(l.label).font(.aeFootnote)
                                Text("\(l.minutes) min × \(euro(l.rate))/h = \(euro(Double(l.cost)))")
                                    .font(.caption2.monospacedDigit()).foregroundStyle(.tertiary)
                            }
                            .accessibilityElement(children: .combine)
                        }
                    }
                    .padding(.top, Space.s2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                } label: {
                    Text("\(live.lines.count) time-cost lines").font(.aeFootnote)
                }
            }
            .glassCard()
        }
    }

    private func figure(_ label: String, _ value: String, _ sub: String, tint: Color = .primary) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label.uppercased()).font(.aeCaption).tracking(0.6).foregroundStyle(.secondary)
            Text(value).font(.aeNumericL).foregroundStyle(tint).contentTransition(.numericText())
            Text(sub).font(.caption2).foregroundStyle(.tertiary).fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
