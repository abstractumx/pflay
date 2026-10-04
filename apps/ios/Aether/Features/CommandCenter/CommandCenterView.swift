import SwiftUI

// Live trip dashboard. Spec: product doc §5.1.
struct CommandCenterView: View {
    @State private var cards = SampleData.cards
    @State private var expanded: UUID?
    @State private var banner: String?
    @State private var lastSync = Date()

    private let columns = [GridItem(.flexible(), spacing: Space.s3), GridItem(.flexible(), spacing: Space.s3)]

    var body: some View {
        ScrollView {
            VStack(spacing: Space.s5) {
                header
                if let banner { alertBanner(banner) }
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
        .task { await simulateGateChange() }
    }

    // MARK: Sections

    private var header: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            Text(SampleData.tripName).font(.aeHero)
            Text(SampleData.leg).font(.aeCallout).foregroundStyle(.secondary)
            TimelineView(.periodic(from: .now, by: 1)) { context in
                let remaining = max(0, SampleData.boarding.timeIntervalSince(context.date))
                HStack(alignment: .firstTextBaseline, spacing: Space.s2) {
                    Text("Boarding in").font(.aeCallout).foregroundStyle(.secondary)
                    Text(Duration.seconds(remaining).formatted(.time(pattern: .minuteSecond)))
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
            Text("Head to Gate \(gate), 9 min walk")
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
        VStack(spacing: Space.s3) {
            SectionLabel(text: "Mission")
            VStack(spacing: 0) {
                link("Live timeline", "list.bullet.below.rectangle", "Arrive JFK 17:20") { TripTimelineView() }
                Divider().padding(.leading, 52)
                link("Cost dashboard", "eurosign.circle", "+7.2% vs estimate") { CostDashboardView() }
                Divider().padding(.leading, 52)
                link("Incident log", "exclamationmark.bubble", "\(SampleData.incidents.count) logged") { IncidentLogView() }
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

    private func alertBanner(_ text: String) -> some View {
        HStack(alignment: .top, spacing: Space.s3) {
            Image(systemName: "arrow.triangle.swap").foregroundStyle(Color.aeWatch)
            VStack(alignment: .leading, spacing: 2) {
                Text("Gate changed").font(.aeHeadline)
                Text(text).font(.aeCallout).foregroundStyle(.secondary)
            }
            Spacer()
            Button {
                withAnimation(Motion.smooth) { banner = nil }
            } label: {
                Image(systemName: "xmark").font(.footnote.weight(.bold)).foregroundStyle(.secondary)
            }
            .accessibilityLabel("Dismiss")
        }
        .glassCard()
        .transition(.move(edge: .top).combined(with: .opacity))
    }

    // MARK: Live simulation

    private var gate: String { cards.first?.primary.replacingOccurrences(of: "Gate ", with: "") ?? "B38" }

    private func simulateGateChange() async {
        try? await Task.sleep(for: .seconds(5))
        guard cards.first?.primary == "Gate B38" else { return }
        Haptics.warning()
        withAnimation(Motion.smooth) {
            cards[0].primary = "Gate B42"
            cards[0].impact = "Gate moved · 4 min further · boarding unchanged"
            cards[0].source = "Cirium · just now"
            banner = "Now B42, 9 min walk. Boarding time unchanged."
            lastSync = Date()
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
