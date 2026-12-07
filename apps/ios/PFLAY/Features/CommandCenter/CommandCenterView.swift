import SwiftUI

// Live trip dashboard. Spec: product doc §5.1.
// Gate, alerts, trip cost and the section details come from `TripStore`; the other cards are still sample data.
struct CommandCenterView: View {
    @Environment(TripStore.self) private var store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var expanded: UUID?
    @State private var lastSync = Date()

    private let columns = [GridItem(.flexible(), spacing: Space.s3), GridItem(.flexible(), spacing: Space.s3)]

    var body: some View {
        ScrollView {
            VStack(spacing: Space.s5) {
                header
                if let alert = store.alerts.first { alertBanner(alert) }
                nowCard
                VStack(spacing: Space.s3) {
                    SectionLabel(text: "Live status")
                    LazyVGrid(columns: columns, spacing: Space.s3) {
                        ForEach(cards) { card in
                            LiveCardView(card: card, expanded: expanded == card.id)
                                .gridCellColumns(expanded == card.id ? 2 : 1)
                                .onTapGesture {
                                    Haptics.selection()
                                    withAnimation(Motion.smooth) { expanded = expanded == card.id ? nil : card.id }
                                }
                        }
                    }
                }
                vitals
                missionLinks
                Text("Synced \(lastSync, style: .relative) ago · 6 sources")
                    .font(.aeFootnote)
                    .foregroundStyle(.tertiary)
            }
            .padding(.horizontal, Space.screen)
            .padding(.bottom, Space.s6)
        }
        .background(Color.aeBase.ignoresSafeArea())
        .refreshable {
            try? await Task.sleep(for: .milliseconds(600))
            lastSync = Date()
        }
        .navigationTitle("Trips")
        .navigationBarTitleDisplayMode(.inline)
        .animation(Motion.adaptive(Motion.smooth, reduce: reduceMotion), value: store.gate)
        .animation(Motion.adaptive(Motion.smooth, reduce: reduceMotion), value: store.alerts)
    }

    // MARK: Sections

    private var header: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            Text(SampleData.tripName).font(.aeHero)
            Text(SampleData.leg).font(.aeCallout).foregroundStyle(.secondary)
            TimelineView(.periodic(from: .now, by: 1)) { context in
                // Trip clock: 11:42 Milan at launch; boarding 14:05 (Schedule), same as web.
                let remaining = max(0, Schedule.boarding.timeIntervalSince(store.clockNow(context.date)))
                HStack(alignment: .firstTextBaseline, spacing: Space.s2) {
                    Text("Boarding in").font(.aeCallout).foregroundStyle(.secondary)
                    Text(Duration.seconds(remaining).formatted(.time(pattern: .hourMinuteSecond)))
                        .font(.aeNumericXL)
                        .foregroundStyle(Color.aeLive)
                        .contentTransition(.numericText(countsDown: true))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, Space.s4)
    }

    private var nowCard: some View {
        VStack(alignment: .leading, spacing: Space.s3) {
            HStack {
                SectionLabel(text: "Now")
                StatusPill(status: .info, text: "Next action")
            }
            Text("Head to Gate \(store.gate), \(Schedule.gate(store.gate).walkMin) min walk")
                .font(.aeTitle2)
                .contentTransition(.opacity)
            Text("Boarding 14:05 · Group 2 · Seat 4A")
                .font(.aeCallout)
                .foregroundStyle(.secondary)
            HStack(spacing: Space.s3) {
                Button { Haptics.light() } label: {
                    Label("Navigate", systemImage: "location.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                Button { Haptics.light() } label: {
                    Label("Pass", systemImage: "qrcode").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
            }
            .controlSize(.large)
            .tint(.aeAccent)
        }
        .glassCard(live: true)
    }

    private var vitals: some View {
        VStack(spacing: Space.s3) {
            SectionLabel(text: "Trip vitals")
            HStack(spacing: Space.s3) {
                vital("In transit", "3h 30m", "clock")
                vital("Carbon", "612 kg", "leaf.fill", tint: .aeCarbon)
                vital("Stress", "Low", "heart.fill", tint: .aeOnTime)
            }
        }
    }

    private func vital(_ title: String, _ value: String, _ symbol: String, tint: Color = .secondary) -> some View {
        VStack(alignment: .leading, spacing: Space.s1) {
            Image(systemName: symbol).foregroundStyle(tint)
            Text(value).font(.aeNumericM)
            Text(title).font(.aeFootnote).foregroundStyle(.secondary)
        }
        .glassCard()
        .accessibilityElement(children: .combine)
    }

    private var missionLinks: some View {
        let live = store.nodes.filter { !$0.isDeleted }
        let totals = tripTotals(store.nodes, estimate: store.estimate)
        let open = store.nodes.filter(isOpenIncident).count
        let merged = store.branches.filter { $0.status == .merged }.count
        return VStack(spacing: Space.s3) {
            SectionLabel(text: "Mission")
            VStack(spacing: 0) {
                link("Journey timeline", "arrow.triangle.branch",
                     "\(live.count) nodes · \(store.branches.count) branch\(store.branches.count == 1 ? "" : "es"), \(merged) merged") { JourneyView() }
                Divider().padding(.leading, 52)
                link("Cost dashboard", "eurosign.circle", "\(percent(totals.variance)) vs estimate") { CostDashboardView() }
                Divider().padding(.leading, 52)
                link("Incident log", "exclamationmark.bubble", "\(totals.incidents.count) logged · \(open) open") { IncidentLogView() }
                Divider().padding(.leading, 52)
                link("Stay channel", "bubble.left.and.bubble.right", "The Greenwich · 1 open request") { StayChannelView() }
            }
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
        }
    }

    private func link<D: View>(_ title: String, _ symbol: String, _ detail: String, @ViewBuilder destination: () -> D) -> some View {
        NavigationLink(destination: destination()) {
            HStack(spacing: Space.s3) {
                Image(systemName: symbol)
                    .font(.title3)
                    .foregroundStyle(Color.aeAccent)
                    .frame(width: 28)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.aeHeadline).foregroundStyle(.primary)
                    Text(detail).font(.aeFootnote).foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
            }
            .padding(Space.s4)
            .contentShape(Rectangle())
        }
    }

    /// A live alert from the store: it leaves on dismiss, when opened on the timeline, or when it goes stale.
    private func alertBanner(_ alert: TripAlert) -> some View {
        HStack(alignment: .top, spacing: Space.s3) {
            Image(systemName: "arrow.triangle.swap").foregroundStyle(alert.level == .critical ? Color.aeCritical : Color.aeWatch)
            VStack(alignment: .leading, spacing: Space.s1) {
                HStack(spacing: Space.s2) {
                    Text(alert.title).font(.aeHeadline)
                    StatusPill(status: alert.level == .critical ? .critical : .watch)
                }
                Text(alert.text).font(.aeCallout).foregroundStyle(.secondary)
                if let node = alert.node {
                    NavigationLink {
                        JourneyView(focus: node)
                            .onAppear { store.clearAlert(alert.id) }
                    } label: {
                        Label("On timeline", systemImage: "arrow.triangle.branch").font(.aeFootnote.weight(.semibold))
                    }
                }
            }
            Spacer()
            Button {
                Haptics.selection()
                store.clearAlert(alert.id)
            } label: {
                Image(systemName: "xmark").font(.footnote.weight(.bold)).foregroundStyle(.secondary)
            }
            .accessibilityLabel("Dismiss")
        }
        .glassCard()
        .transition(reduceMotion ? .opacity : .move(edge: .top).combined(with: .opacity))
    }

    // MARK: Store-derived cards (web `useLiveCards()` in lib/live.ts)

    private var cards: [LiveCard] {
        let totals = tripTotals(store.nodes, estimate: store.estimate)
        let moved = store.gate != "B38"
        return SampleData.cards.map { card in
            var c = card
            switch c.key {
            case "flight":
                c.primary = "Gate \(store.gate)"
                if moved {
                    let extra = Schedule.gate(store.gate).walkMin - Schedule.gate("B38").walkMin
                    c.impact = "Gate moved to \(store.gate) · +\(extra) min walk · boarding unchanged"
                    c.source = "Cirium · just now"
                }
            case "cost":
                c.primary = euro(totals.spent)
                c.impact = "\(percent(totals.variance)) vs \(euro(store.estimate)) estimate"
                c.status = abs(totals.variance) < 0.05 ? .onTime : .watch
                c.source = "Journey timeline · live"
            default: break
            }
            return c
        }
    }
}

struct LiveCardView: View {
    let card: LiveCard
    let expanded: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            HStack {
                Image(systemName: card.symbol)
                    .foregroundStyle(card.live ? Color.aeLive : .secondary)
                Spacer()
                StatusPill(status: card.status)
            }
            Text(card.title).font(.aeFootnote).foregroundStyle(.secondary)
            Text(card.primary)
                .font(.aeNumericM)
                .contentTransition(.numericText())
            Text(card.impact)
                .font(.aeFootnote)
                .lineLimit(expanded ? nil : 2)
                .fixedSize(horizontal: false, vertical: true)
            if expanded {
                Divider()
                ForEach(card.detail, id: \.0) { row in
                    HStack {
                        Text(row.0).foregroundStyle(.secondary)
                        Spacer()
                        Text(row.1)
                    }
                    .font(.aeFootnote)
                }
            }
            Text(card.source).font(.caption2).foregroundStyle(.tertiary)
        }
        .glassCard(live: card.live)
        .accessibilityElement(children: .combine)
        .accessibilityHint(expanded ? "Double-tap to collapse" : "Double-tap for details")
    }
}
