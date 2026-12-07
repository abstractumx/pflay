import SwiftUI

// Journey Timeline: the trip drawn as a git history, the single record every trip screen writes to.
// Spec: product doc §5.12. Same as web: apps/web/src/app/trips/journey/JourneyTimeline.tsx.
struct JourneyView: View {
    enum Mode: String, CaseIterable { case live = "Live", completed = "Completed", empty = "Empty" }
    enum Filter: String, CaseIterable {
        case all = "All", flights = "Flights", costs = "Costs", incidents = "Incidents", people = "People",
             events = "Events", media = "Media"

        func matches(_ n: JourneyNode) -> Bool {
            switch self {
            case .all: true
            case .flights: n.type == .transit
            case .costs: n.type == .expense || (n.cost ?? 0) != 0 || (n.amount ?? 0) > 0
            case .incidents: n.type == .incident
            case .people: n.type == .encounter
            case .events: n.type == .event
            case .media: n.media != nil
            }
        }
    }

    @Environment(TripStore.self) private var store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var modeChoice: Mode = .live
    @State private var filter: Filter = .all
    @State private var phase: PhaseID?
    @State private var newestFirst = false
    @State private var expanded: String?
    @State private var adding = false
    private let focus: String?

    /// `focus` and `phase` are the deep links (web `#node=<id>`, `#phase=<id>`).
    init(focus: String? = nil, phase: PhaseID? = nil) {
        self.focus = focus
        _phase = State(initialValue: phase)
        _expanded = State(initialValue: focus ?? "n4")
    }

    private var mode: Mode { store.archived ? .completed : modeChoice }

    private var shown: [JourneyNode] {
        var base = store.nodes
        if mode == .completed { base = base.map { var n = $0; n.state = .done; return n } }
        return newestFirst && mode == .live ? base.reversed() : base
    }

    var body: some View {
        let shown = shown
        // The Now line sits where done meets upcoming; it pins to the top once scrolled past.
        let split = mode == .live ? shown.indices.dropFirst().first { shown[$0 - 1].state != shown[$0].state } : nil
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
                    Section {
                        header.padding(.horizontal, Space.screen).padding(.bottom, Space.s4)
                    }
                    if mode != .empty {
                        Section {
                            rows(shown, range: 0..<(split ?? shown.count))
                        }
                        if let split {
                            Section {
                                rows(shown, range: split..<shown.count)
                            } header: {
                                NowLine { adding = true }
                            }
                        }
                        if mode == .completed {
                            WhoIMet(people: store.nodes.filter { !$0.isDeleted && $0.person != nil })
                                .padding(.horizontal, Space.screen)
                                .padding(.top, Space.s5)
                        }
                    }
                }
                .padding(.bottom, Space.s6)
            }
            .background(Color.aeBase.ignoresSafeArea())
            .onAppear {
                guard let focus else { return }
                Task {
                    try? await Task.sleep(for: .milliseconds(250))
                    withAnimation(Motion.adaptive(Motion.smooth, reduce: reduceMotion)) { proxy.scrollTo(focus, anchor: .center) }
                }
            }
        }
        .navigationTitle("Journey")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if mode == .live {
                Button {
                    Haptics.selection()
                    newestFirst.toggle()
                } label: {
                    Label(newestFirst ? "Newest first" : "Oldest first", systemImage: "arrow.up.arrow.down")
                }
            }
        }
        .sheet(isPresented: $adding) {
            AddNodeSheet { id in expanded = id }
        }
    }

    // MARK: Header

    @ViewBuilder private var header: some View {
        VStack(alignment: .leading, spacing: Space.s4) {
            if store.archived {
                Label("Archived · frozen timeline · read-only except notes and late reward updates", systemImage: "lock.fill")
                    .font(.aeFootnote).foregroundStyle(.secondary)
            } else {
                VStack(alignment: .leading, spacing: Space.s1) {
                    SectionLabel(text: "Preview state")
                    Picker("Preview state", selection: $modeChoice) {
                        ForEach(Mode.allCases, id: \.self) { Text($0.rawValue) }
                    }
                    .pickerStyle(.segmented)
                    Text("Sample trip · kept in memory until the app quits").font(.caption2).foregroundStyle(.tertiary)
                }
            }
            switch mode {
            case .empty:
                EmptyJourney()
            case .completed:
                Debrief(nodes: store.nodes, branches: store.branches)
                TimeLedgerCard()
                filters
                phaseLegend
            case .live:
                totals
                TimeLedgerCard()
                filters
                phaseLegend
            }
        }
        .padding(.top, Space.s3)
    }

    private var totals: some View {
        let live = store.nodes.filter { !$0.isDeleted }
        let deleted = store.nodes.count - live.count
        let costDelta = live.reduce(0) { $0 + ($1.cost ?? 0) }
        let timeDelta = live.filter { $0.lane == .branch }.reduce(0) { $0 + ($1.waitMin ?? 0) }
        let merged = store.branches.filter { $0.status == .merged }.count
        let column = GridItem(.flexible(), alignment: .topLeading)
        return LazyVGrid(columns: [column, column, column], alignment: .leading, spacing: Space.s3) {
            JourneyFigure(label: "Nodes", value: "\(live.count)", sub: deleted > 0 ? "\(deleted) deleted" : nil)
            JourneyFigure(label: "Branches", value: "\(store.branches.count)", sub: "\(merged) merged")
            JourneyFigure(label: "Encounters", value: "\(live.filter { $0.person != nil }.count)")
            JourneyFigure(label: "Cost Δ", value: "+" + euro(costDelta), tint: .aeWatch)
            JourneyFigure(label: "Time Δ", value: "+\(timeDelta) min", tint: .aeWatch)
        }
        .glassCard()
    }

    private var filters: some View {
        let nodes = store.nodes.filter { !$0.isDeleted }
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Space.s2) {
                ForEach(Filter.allCases, id: \.self) { f in
                    ChipButton(title: f.rawValue, count: nodes.filter(f.matches).count, selected: filter == f) {
                        Haptics.selection()
                        filter = f
                    }
                }
            }
        }
        .scrollClipDisabled()
    }

    private var phaseLegend: some View {
        let nodes = store.nodes.filter { !$0.isDeleted }
        return VStack(alignment: .leading, spacing: Space.s2) {
            SectionLabel(text: "Phases")
            FlowLayout(spacing: Space.s2) {
                ForEach(PhaseID.allCases, id: \.self) { id in
                    let count = nodes.filter { $0.phase == id }.count
                    ChipButton(title: id.name, count: count, selected: phase == id, action: {
                        Haptics.selection()
                        phase = phase == id ? nil : id
                    }, leading: {
                        RoundedRectangle(cornerRadius: 2).fill(id.color).frame(width: 14, height: 8)
                    })
                    .disabled(count == 0)
                    .opacity(count == 0 ? 0.4 : 1)
                }
                HStack(spacing: Space.s1) {
                    RoundedRectangle(cornerRadius: 2).fill(Color.aeBranch).frame(width: 14, height: 8)
                    Text("Deviation")
                }
                .font(.aeFootnote)
                .padding(.horizontal, Space.s3)
                .padding(.vertical, Space.s1 + 2)
            }
        }
    }

    // MARK: Rows

    @ViewBuilder private func rows(_ shown: [JourneyNode], range: Range<Int>) -> some View {
        // Keyed by node id, not index: inserting a node (the live gate change, a manual node) shifts every index after it.
        ForEach(range.map { Indexed(index: $0, node: shown[$0]) }) { item in
            let i = item.index, node = item.node
            let prev = i > 0 ? shown[i - 1] : nil
            let span = shown.filter { $0.phase == node.phase }
            VStack(alignment: .leading, spacing: 0) {
                if prev?.phase != node.phase {
                    PhaseHeaderRow(phase: node.phase, count: span.filter { !$0.isDeleted }.count,
                                   from: span.first?.localTime ?? "", to: span.last?.localTime ?? "",
                                   first: i == 0, upcoming: node.state == .upcoming)
                }
                JourneyRow(
                    node: node, first: i == 0, last: i == shown.count - 1, reversed: newestFirst && mode == .live,
                    dimmed: !filter.matches(node) || (phase != nil && node.phase != phase),
                    expanded: expanded == node.id,
                    onToggle: {
                        Haptics.selection()
                        withAnimation(Motion.adaptive(Motion.smooth, reduce: reduceMotion)) {
                            expanded = expanded == node.id ? nil : node.id
                        }
                    })
            }
            .id(node.id)
            .padding(.horizontal, Space.s2)
        }
    }
}

// MARK: - Pieces

private struct Indexed: Identifiable {
    let index: Int
    let node: JourneyNode
    var id: String { node.id }
}

struct JourneyFigure: View {
    let label: String
    let value: String
    var sub: String? = nil
    var tint: Color = .primary

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label.uppercased()).font(.aeCaption).tracking(0.6).foregroundStyle(.secondary)
            Text(value).font(.aeNumericM).foregroundStyle(tint).contentTransition(.numericText())
            if let sub { Text(sub).font(.caption2).foregroundStyle(.tertiary) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// Completed state: the header becomes the debrief summary (§5.8, §5.12).
private struct Debrief: View {
    let nodes: [JourneyNode]
    let branches: [Branch]

    var body: some View {
        let live = nodes.filter { !$0.isDeleted }
        let costDelta = live.reduce(0) { $0 + ($1.cost ?? 0) }
        let minutes = live.filter { $0.lane == .branch }.reduce(0) { $0 + ($1.waitMin ?? 0) }
        let biggest = branches.max { $0.cost < $1.cost }
        VStack(alignment: .leading, spacing: Space.s2) {
            SectionLabel(text: "Debrief · trip complete")
            Text("\(branches.count) deviation\(branches.count == 1 ? "" : "s") · +\(minutes) min · +\(euro(costDelta))")
                .font(.aeTitle2)
            Text("\(nodes.count) nodes recorded." + (biggest.map { " Biggest cost: the \($0.name.lowercased()) branch (+\(euro($0.cost)))." } ?? ""))
                .font(.aeCallout).foregroundStyle(.secondary)
        }
        .glassCard()
    }
}

private struct WhoIMet: View {
    let people: [JourneyNode]

    var body: some View {
        VStack(spacing: Space.s3) {
            SectionLabel(text: "Who I met")
            ForEach(people) { n in
                HStack(spacing: Space.s3) {
                    Text(initials(n.person?.name ?? ""))
                        .font(.aeFootnote.weight(.semibold))
                        .frame(width: 40, height: 40)
                        .background(Color.aeInset, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text(n.person?.name ?? "").font(.aeHeadline)
                        Text("\(n.place) · \(n.localTime)").font(.aeFootnote).foregroundStyle(.secondary).lineLimit(1)
                    }
                    Spacer()
                }
                .glassCard()
                .accessibilityElement(children: .combine)
            }
        }
    }
}

private struct EmptyJourney: View {
    var body: some View {
        HStack(alignment: .top, spacing: Space.s4) {
            VStack(spacing: 0) {
                Circle().strokeBorder(Color.aeLive, style: StrokeStyle(lineWidth: 2, dash: [3, 3])).frame(width: 16, height: 16)
                Rectangle().fill(.clear).frame(width: 2, height: 120)
                    .overlay(Line().stroke(Color.secondary, style: StrokeStyle(lineWidth: 2, dash: [4, 4])))
            }
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Space.s3) {
                Text("Your first trip starts here").font(.aeTitle2)
                Text("Every trip becomes a permanent record: the plan as a trunk, every deviation as a branch, every moment as a node.")
                    .font(.aeCallout).foregroundStyle(.secondary)
                FlowLayout {
                    Label("Import from email", systemImage: "envelope")
                    Label("Add from Calendar", systemImage: "calendar")
                    Label("Plan in Explore", systemImage: "arrow.triangle.branch")
                }
                .font(.aeFootnote)
                .foregroundStyle(.secondary)
                Text("Import and Calendar arrive with the API (V1).").font(.caption2).foregroundStyle(.tertiary)
            }
        }
        .glassCard()
    }

    private struct Line: Shape {
        func path(in rect: CGRect) -> Path {
            var p = Path()
            p.move(to: CGPoint(x: rect.midX, y: rect.minY))
            p.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
            return p
        }
    }
}

#Preview {
    NavigationStack { JourneyView() }
        .environment(TripStore())
        .preferredColorScheme(.dark)
}
