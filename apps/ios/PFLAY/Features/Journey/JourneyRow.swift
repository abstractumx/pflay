import SwiftUI

// One timeline row: time column, the git-tree graph, the node card. Geometry ported from web
// `JourneyTimeline.tsx` (TRUNK, LANE, NODE_Y): lane 0 = trunk in the phase color, lane 1 = branch in yellow,
// a `fork` curves trunk → branch and a `merge` curves back. Done is solid, upcoming dashed.
enum JourneyGeometry {
    static let timeWidth: CGFloat = 52
    static let graphWidth: CGFloat = 40
    static let trunk: CGFloat = 12
    static let lane: CGFloat = 30
    static let nodeY: CGFloat = 22
    static let tickY: CGFloat = 6
    static let dimmedHeight: CGFloat = 12
}

struct JourneyRow: View {
    let node: JourneyNode
    let first: Bool
    let last: Bool
    let reversed: Bool
    let dimmed: Bool
    let expanded: Bool
    let onToggle: () -> Void

    @Environment(TripStore.self) private var store
    private typealias G = JourneyGeometry

    var body: some View {
        let p = store.pricing
        let tc = (node.waitMin ?? 0) > 0 ? timeCost(minutes: node.waitMin!, rate: rateFor(node, rates: p.rates, tripType: p.tripType)) : nil
        HStack(alignment: .top, spacing: 0) {
            timeColumn(tc)
                .frame(width: G.timeWidth, alignment: .trailing)
                .opacity(dimmed ? 0 : 1)
            Color.clear.frame(width: G.graphWidth)
            if !dimmed {
                VStack(alignment: .leading, spacing: 0) {
                    Button(action: onToggle) { summary }
                        .buttonStyle(.plain)
                        .accessibilityElement(children: .combine)
                        .accessibilityLabel(accessibilityText(tc))
                        .accessibilityHint(expanded ? "Collapses the node" : "Shows the node's details")
                    if expanded {
                        NodeDetailView(node: node)
                            .padding(.top, Space.s2)
                            .transition(.opacity)
                    }
                }
                .padding(.vertical, Space.s2)
                .padding(.trailing, Space.s3)
            } else {
                Spacer(minLength: 0)
            }
        }
        .frame(minHeight: dimmed ? G.dimmedHeight : 52, maxHeight: dimmed ? G.dimmedHeight : nil, alignment: .top)
        .background(alignment: .topLeading) {
            HStack(spacing: 0) {
                Color.clear.frame(width: G.timeWidth)
                RowGraph(node: node, first: first, last: last, reversed: reversed, dimmed: dimmed).frame(width: G.graphWidth)
                Spacer(minLength: 0)
            }
            .accessibilityHidden(true)
        }
        .background(expanded ? Color.aeElevated.opacity(0.6) : .clear)
        .accessibilityHidden(dimmed)
    }

    private func timeColumn(_ tc: Int?) -> some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(node.localTime)
                .font(.aeFootnote.monospacedDigit())
                .foregroundStyle(node.state == .upcoming ? .tertiary : .secondary)
            if let tc {
                Label(euro(Double(tc)), systemImage: "timer")
                    .labelStyle(.titleAndIcon)
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(Color.aeWatch)
                    .accessibilityLabel("Time cost \(euro(Double(tc))), non-cash")
            }
        }
        .padding(.top, Space.s3)
    }

    private var summary: some View {
        let upcoming = node.state == .upcoming
        return HStack(alignment: .top, spacing: Space.s2) {
            VStack(alignment: .leading, spacing: Space.s1) {
                Text(node.title)
                    .font(.aeHeadline)
                    .strikethrough(node.isDeleted, color: .aeCritical)
                    .foregroundStyle(upcoming || node.isDeleted ? .secondary : .primary)
                    .multilineTextAlignment(.leading)
                pills
                Text(meta).font(.caption2).foregroundStyle(.tertiary)
                if let e = node.event, !node.isDeleted {
                    Text(eventLine(e)).font(.caption2).foregroundStyle(.secondary)
                }
                if let d = node.deleted {
                    Text("Reason: \(d.reason)").font(.aeFootnote).foregroundStyle(Color.aeCritical)
                } else {
                    Text(node.detail).font(.aeFootnote).foregroundStyle(.secondary).lineLimit(expanded ? nil : 2)
                }
            }
            Spacer(minLength: Space.s1)
            VStack(alignment: .trailing, spacing: 2) {
                if let cost = node.cost, cost != 0 {
                    Text("+" + euro(cost))
                        .font(.aeFootnote.monospacedDigit())
                        .strikethrough(node.isDeleted)
                        .foregroundStyle(node.isDeleted ? Color.secondary : Color.aeWatch)
                }
                Text(node.source).font(.caption2).foregroundStyle(.tertiary).multilineTextAlignment(.trailing)
            }
            .frame(maxWidth: 84, alignment: .trailing)
        }
        .contentShape(Rectangle())
    }

    @ViewBuilder private var pills: some View {
        let hasPills = node.isDeleted || node.manual || node.incident != nil || !node.attachments.isEmpty || node.pending != nil
        if hasPills {
            FlowLayout(spacing: Space.s1) {
                if let d = node.deleted {
                    StatusPill(status: .critical, text: "Deleted \(d.at.hhmm(in: node.zone))")
                }
                if node.manual && !node.isDeleted {
                    Label("Manual", systemImage: "hand.point.up.left").font(.caption2).foregroundStyle(.secondary)
                        .padding(.horizontal, Space.s1 + 2).padding(.vertical, 2)
                        .overlay(Capsule().strokeBorder(Color.aeSeparator))
                }
                if let i = node.incident, !node.isDeleted {
                    StatusPill(status: i.state == .resolved ? .onTime : i.severity.status, text: "\(i.kind.rawValue) · \(i.severity.rawValue)")
                    StatusPill(status: i.state == .resolved ? .onTime : .info,
                               text: i.state == .resolved ? "Resolved · \(i.disposition?.rawValue ?? "")" : i.state.rawValue)
                }
                if !node.attachments.isEmpty {
                    Label("\(node.attachments.count)", systemImage: "paperclip").font(.caption2).foregroundStyle(Color.aeAccent)
                }
                if node.pending == true && !node.isDeleted {
                    StatusPill(status: .watch, text: "Waiting to sync")
                }
            }
        }
    }

    private var meta: String {
        var parts = [node.type.label, node.phase.name]
        if node.state == .upcoming { parts.append("Upcoming") }
        if node.lane == .branch { parts.append(node.branch.map { "Branch \($0)" } ?? "Detour") }
        if isConsumption(node) { parts.append("Consumption · cash") }
        return parts.joined(separator: " · ")
    }

    private func eventLine(_ e: EventInfo) -> String {
        var s = "\(e.name) · \(e.start.hhmm(in: node.zone))–\(e.end.hhmm(in: node.zone))"
        if !e.people.isEmpty { s += " · with \(e.people.joined(separator: ", "))" }
        if let r = e.recorded { s += " · \(euro(r, cents: true)) " + (e.payer == .you ? "paid by you" : "paid by \(e.payerName ?? "partner")") }
        return s + (e.planned ? " · planned" : " · extra")
    }

    private func accessibilityText(_ tc: Int?) -> String {
        var parts = [node.localTime, node.title, node.type.label, node.phase.name, node.state == .upcoming ? "upcoming" : "done"]
        if node.lane == .branch { parts.append("on a deviation branch") }
        if let d = node.deleted { parts.append("deleted: \(d.reason)") } else { parts.append(node.detail) }
        if let cost = node.cost, cost != 0 { parts.append("plus \(euro(cost)) against the plan") }
        if let tc { parts.append("time cost \(euro(Double(tc))), non-cash") }
        return parts.joined(separator: ", ")
    }
}

/// Draws one row's slice of the graph. Rows stack edge to edge, so the lines join into one tree.
struct RowGraph: View {
    let node: JourneyNode
    let first: Bool
    let last: Bool
    let reversed: Bool
    let dimmed: Bool
    private typealias G = JourneyGeometry

    var body: some View {
        Canvas { ctx, size in
            let h = size.height
            let y = dimmed ? G.tickY : G.nodeY
            let upcoming = node.state == .upcoming
            let pc = node.phase.color
            let branchStroke = StrokeStyle(lineWidth: 2, lineCap: .round)
            // In newest-first order a fork draws like a merge and vice versa.
            let forkHere = reversed ? node.merge : node.fork
            let mergeHere = reversed ? node.fork : node.merge
            let onBranch = node.lane == .branch
            let detour = node.type == .event && onBranch && node.branch == nil

            // Trunk
            var trunk = Path()
            trunk.move(to: CGPoint(x: G.trunk, y: first ? y : 0))
            trunk.addLine(to: CGPoint(x: G.trunk, y: last ? y : h))
            ctx.stroke(trunk, with: .color(upcoming ? pc.opacity(0.55) : pc),
                       style: StrokeStyle(lineWidth: 2, dash: upcoming ? [4, 3] : []))

            // Branch lane through the row
            if onBranch && !detour {
                ctx.stroke(vertical(G.lane, 0, h), with: .color(.aeBranch), style: branchStroke)
            }
            // A detour (an event that replaced a planned block) leaves and rejoins within the row
            if detour && !dimmed {
                var p = Path()
                p.move(to: CGPoint(x: G.trunk, y: 0))
                p.addCurve(to: CGPoint(x: G.lane, y: y), control1: CGPoint(x: G.trunk, y: 10), control2: CGPoint(x: G.lane, y: 8))
                p.addCurve(to: CGPoint(x: G.trunk, y: y * 2), control1: CGPoint(x: G.lane, y: y + 14), control2: CGPoint(x: G.trunk, y: y + 12))
                ctx.stroke(p, with: .color(.aeBranch), style: branchStroke)
            }
            if forkHere {
                if dimmed {
                    ctx.stroke(vertical(G.lane, 0, h), with: .color(.aeBranch), style: branchStroke)
                } else {
                    var p = Path()
                    p.move(to: CGPoint(x: G.trunk, y: y))
                    p.addCurve(to: CGPoint(x: G.lane, y: y + 28), control1: CGPoint(x: G.trunk, y: y + 18), control2: CGPoint(x: G.lane, y: y + 10))
                    p.addLine(to: CGPoint(x: G.lane, y: h))
                    ctx.stroke(p, with: .color(.aeBranch), style: branchStroke)
                }
            }
            if mergeHere {
                var p = Path()
                p.move(to: CGPoint(x: G.lane, y: 0))
                p.addCurve(to: CGPoint(x: G.trunk, y: y), control1: CGPoint(x: G.lane, y: y * 0.55), control2: CGPoint(x: G.trunk, y: y * 0.35))
                ctx.stroke(p, with: .color(.aeBranch), style: branchStroke)
            }

            // Marker
            let x = onBranch ? G.lane : G.trunk
            if dimmed {
                ctx.stroke(Path { $0.move(to: CGPoint(x: x - 5, y: y)); $0.addLine(to: CGPoint(x: x + 5, y: y)) },
                           with: .color(.secondary), lineWidth: 1)
            } else {
                let color: Color = node.isDeleted ? .secondary : node.type == .incident ? .aeWatch : pc
                NodeMarkerShape.draw(node.type, in: CGRect(x: x - 8, y: y - 8, width: 16, height: 16), color: color,
                                     hollow: upcoming || node.isDeleted, deleted: node.isDeleted, context: ctx)
            }
        }
    }

    private func vertical(_ x: CGFloat, _ y0: CGFloat, _ y1: CGFloat) -> Path {
        Path { $0.move(to: CGPoint(x: x, y: y0)); $0.addLine(to: CGPoint(x: x, y: y1)) }
    }
}

/// A phase starts: diamond on the trunk, the phase name in its color, node count and time span.
struct PhaseHeaderRow: View {
    let phase: PhaseID
    let count: Int
    let from: String
    let to: String
    let first: Bool
    let upcoming: Bool
    private typealias G = JourneyGeometry

    var body: some View {
        HStack(spacing: 0) {
            Color.clear.frame(width: G.timeWidth)
            Canvas { ctx, size in
                if !first {
                    var p = Path()
                    p.move(to: CGPoint(x: G.trunk, y: 0))
                    p.addLine(to: CGPoint(x: G.trunk, y: size.height))
                    ctx.stroke(p, with: .color(phase.color), style: StrokeStyle(lineWidth: 2, dash: upcoming ? [4, 3] : []))
                }
                let c = CGPoint(x: G.trunk, y: size.height / 2)
                var d = Path()
                d.addLines([CGPoint(x: c.x, y: c.y - 6), CGPoint(x: c.x + 6, y: c.y), CGPoint(x: c.x, y: c.y + 6), CGPoint(x: c.x - 6, y: c.y)])
                d.closeSubpath()
                ctx.fill(d, with: .color(phase.color))
            }
            .frame(width: G.graphWidth)
            HStack(spacing: Space.s2) {
                Text(phase.name.uppercased()).font(.aeCaption.weight(.bold)).tracking(0.6).foregroundStyle(phase.color)
                Text("\(count) nodes · \(from) → \(to)").font(.caption2.monospacedDigit()).foregroundStyle(.tertiary)
                Rectangle().fill(phase.color.opacity(0.35)).frame(height: 1)
            }
            .padding(.leading, Space.s2)
            .overlay(alignment: .leading) { Rectangle().fill(phase.color).frame(width: 2) }
            .padding(.trailing, Space.s3)
        }
        .frame(height: 32)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Phase \(phase.name), \(count) nodes, \(from) to \(to)")
        .accessibilityAddTraits(.isHeader)
    }
}

/// The Now line between done and upcoming: trip clock, free time to boarding and the add-node action.
/// It is the header of the upcoming section, so it pins to the top once scrolled past.
struct NowLine: View {
    let onAdd: () -> Void
    @Environment(TripStore.self) private var store
    private typealias G = JourneyGeometry

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let now = store.clockNow(context.date)
            let secs = max(0, Int(Schedule.boarding.timeIntervalSince(now)))
            let left = secs / 60
            let buffer = left - Schedule.gateCutoffMin - Schedule.gate(store.gate).walkMin
            HStack(spacing: 0) {
                VStack(alignment: .trailing, spacing: 0) {
                    Text("NOW").font(.aeCaption.weight(.bold)).foregroundStyle(Color.aeLive)
                    Text(now.hhmm(in: Schedule.milan)).font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                }
                .frame(width: G.timeWidth, alignment: .trailing)
                NowMarker().frame(width: G.graphWidth, height: 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Free time to boarding")
                        .font(.caption2).foregroundStyle(.secondary)
                    Text(Duration.seconds(secs).formatted(.time(pattern: .hourMinuteSecond)))
                        .font(.aeNumericM).foregroundStyle(Color.aeLive)
                        .contentTransition(.numericText(countsDown: true))
                    StatusPill(status: buffer < 0 ? .critical : buffer < 45 ? .watch : .onTime,
                               text: "Buffer \(buffer) min · " + (buffer < 0 ? "missed" : buffer < 45 ? "tight" : "safe"))
                }
                .accessibilityElement(children: .combine)
                Spacer(minLength: Space.s2)
                Button {
                    Haptics.selection()
                    onAdd()
                } label: {
                    Label("Add node", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.small)
                .tint(.aeAccent)
                .padding(.trailing, Space.s3)
            }
            .padding(.vertical, Space.s2)
            .padding(.horizontal, Space.s2)
            .background(.bar)
            .overlay(alignment: .top) { Rectangle().fill(Color.aeLive.opacity(0.35)).frame(height: 0.5) }
            .overlay(alignment: .bottom) { Rectangle().fill(Color.aeLive.opacity(0.35)).frame(height: 0.5) }
        }
    }
}

/// The now node: a ring that pulses, static with Reduce Motion. The only pulsing element on the screen.
private struct NowMarker: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false
    private typealias G = JourneyGeometry

    var body: some View {
        GeometryReader { geo in
            ZStack {
                Rectangle().fill(Color.aeLive).frame(width: 2)
                Circle().fill(Color.aeLive.opacity(0.35)).frame(width: 16, height: 16)
                    .scaleEffect(pulse ? 2 : 1).opacity(pulse ? 0 : 1)
                Circle().fill(Color.aeBase).frame(width: 16, height: 16)
                    .overlay(Circle().strokeBorder(Color.aeLive, lineWidth: 2))
            }
            .frame(width: 20, height: geo.size.height)
            .position(x: G.trunk, y: geo.size.height / 2)
        }
        .accessibilityHidden(true)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { pulse = true }
        }
        .onChange(of: reduceMotion) { _, reduce in if reduce { pulse = false } }
    }
}
