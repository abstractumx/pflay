import SwiftUI

// MARK: - Status

enum Status: String {
    case onTime, watch, delayed, critical, info

    var color: Color {
        switch self {
        case .onTime: .aeOnTime
        case .watch: .aeWatch
        case .delayed: .aeDelayed
        case .critical: .aeCritical
        case .info: .aeInfo
        }
    }

    var label: String {
        switch self {
        case .onTime: "On time"
        case .watch: "Watch"
        case .delayed: "Delayed"
        case .critical: "Critical"
        case .info: "Update"
        }
    }

    var symbol: String {
        switch self {
        case .onTime: "checkmark.circle.fill"
        case .watch: "exclamationmark.circle.fill"
        case .delayed: "clock.badge.exclamationmark.fill"
        case .critical: "xmark.octagon.fill"
        case .info: "info.circle.fill"
        }
    }
}

struct StatusPill: View {
    let status: Status
    var text: String? = nil

    var body: some View {
        Label(text ?? status.label, systemImage: status.symbol)
            .labelStyle(.titleAndIcon)
            .font(.aeCaption)
            .foregroundStyle(status.color)
            .padding(.horizontal, Space.s2)
            .padding(.vertical, Space.s1)
            .background(status.color.opacity(0.16), in: Capsule())
            .fixedSize() // natural size in any container (List rows, FlowLayout)
            .accessibilityElement(children: .combine)
    }
}

// MARK: - Glass card

struct GlassCard: ViewModifier {
    var live = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var breathe = false

    func body(content: Content) -> some View {
        content
            .padding(Space.s4)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: Radius.card, style: .continuous)
                    .strokeBorder(live ? Color.aeLive.opacity(0.5) : Color.white.opacity(0.08), lineWidth: 1)
            )
            .shadow(color: live && !reduceMotion ? Color.aeLive.opacity(breathe ? 0.4 : 0.15) : .clear, radius: 24)
            .onAppear {
                guard live, !reduceMotion else { return }
                withAnimation(.easeInOut(duration: 1.6).repeatForever(autoreverses: true)) { breathe = true }
            }
    }
}

extension View {
    func glassCard(live: Bool = false) -> some View { modifier(GlassCard(live: live)) }
}

// MARK: - Section label

struct SectionLabel: View {
    let text: String
    var body: some View {
        Text(text.uppercased())
            .font(.aeCaption)
            .tracking(0.6)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Cost meter

struct CostMeter: View {
    let estimate: Double
    let actual: Double
    let segments: [(String, Double, Color)]

    private var variance: Double { (actual - estimate) / estimate }
    private var varianceStatus: Status {
        switch abs(variance) {
        case ..<0.05: .onTime
        case ..<0.15: .watch
        default: .delayed
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s3) {
            HStack(alignment: .firstTextBaseline) {
                Text(actual, format: .currency(code: "EUR").precision(.fractionLength(0)))
                    .font(.aeNumericL)
                    .contentTransition(.numericText(value: actual))
                Text("of \(estimate, format: .currency(code: "EUR").precision(.fractionLength(0))) est.")
                    .font(.aeFootnote)
                    .foregroundStyle(.secondary)
                Spacer()
                StatusPill(status: varianceStatus,
                           text: variance.formatted(.percent.precision(.fractionLength(1)).sign(strategy: .always())))
            }
            GeometryReader { geo in
                let total = max(actual, estimate)
                HStack(spacing: 2) {
                    ForEach(segments.indices, id: \.self) { i in
                        Rectangle()
                            .fill(segments[i].2)
                            .frame(width: max(0, geo.size.width * segments[i].1 / total - 2))
                    }
                }
                .overlay(alignment: .leading) {
                    Rectangle()
                        .fill(Color.primary)
                        .frame(width: 2)
                        .offset(x: geo.size.width * estimate / total)
                }
            }
            .frame(height: 10)
            .clipShape(Capsule())
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Flow layout

/// Lays children out left to right and wraps to a new line when the row is full (chips, pills, linked items).
struct FlowLayout: Layout {
    var spacing: CGFloat = Space.s2

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(subviews, width: proposal.width ?? .infinity)
        let height = rows.reduce(0) { $0 + $1.height } + spacing * CGFloat(max(0, rows.count - 1))
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: proposal.width ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in arrange(subviews, width: bounds.width) {
            var x = bounds.minX
            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: y + (row.height - size.height) / 2), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row { var indices: [Int] = []; var width: CGFloat = 0; var height: CGFloat = 0 }

    private func arrange(_ subviews: Subviews, width: CGFloat) -> [Row] {
        var rows: [Row] = [Row()]
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let needed = rows[rows.count - 1].indices.isEmpty ? size.width : rows[rows.count - 1].width + spacing + size.width
            if needed > width, !rows[rows.count - 1].indices.isEmpty {
                rows.append(Row())
            }
            var row = rows[rows.count - 1]
            row.width = row.indices.isEmpty ? size.width : row.width + spacing + size.width
            row.height = max(row.height, size.height)
            row.indices.append(index)
            rows[rows.count - 1] = row
        }
        return rows.filter { !$0.indices.isEmpty }
    }
}

// MARK: - Chip

/// A selectable chip with an optional count. Selection shows as a checkmark plus the accent, never color alone.
struct ChipButton<Leading: View>: View {
    let title: String
    var count: Int? = nil
    var selected = false
    var action: () -> Void
    @ViewBuilder var leading: () -> Leading

    var body: some View {
        Button(action: action) {
            HStack(spacing: Space.s1) {
                if selected { Image(systemName: "checkmark").font(.caption2.weight(.bold)) }
                leading()
                Text(title)
                if let count { Text("\(count)").monospacedDigit().foregroundStyle(.secondary) }
            }
            .font(.aeFootnote.weight(selected ? .semibold : .regular))
            .foregroundStyle(selected ? Color.aeAccent : .primary)
            .padding(.horizontal, Space.s3)
            .padding(.vertical, Space.s1 + 2)
            .background(selected ? Color.aeAccent.opacity(0.16) : Color.aeInset,
                        in: RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

extension ChipButton where Leading == EmptyView {
    init(title: String, count: Int? = nil, selected: Bool = false, action: @escaping () -> Void) {
        self.init(title: title, count: count, selected: selected, action: action, leading: { EmptyView() })
    }
}

// MARK: - Journey node marker

/// One shape per node type (§5.12), drawn in a 16 × 16 box. Shared by the timeline graph and the add-node form.
enum NodeMarkerShape {
    static func path(_ type: NodeType, in r: CGRect) -> Path {
        let s = r.width / 16
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * s, y: r.minY + y * s) }
        func polygon(_ pts: [(CGFloat, CGFloat)]) -> Path {
            var path = Path()
            path.addLines(pts.map { p($0.0, $0.1) })
            path.closeSubpath()
            return path
        }
        switch type {
        case .transit:
            return Path(ellipseIn: CGRect(origin: p(2.5, 2.5), size: CGSize(width: 11 * s, height: 11 * s)))
        case .stay:
            return Path(CGRect(origin: p(2.5, 2.5), size: CGSize(width: 11 * s, height: 11 * s)))
        case .incident:
            return polygon([(8, 0.5), (15.5, 8), (8, 15.5), (0.5, 8)])
        case .expense:
            return polygon([(8, 1.5), (14.5, 13.5), (1.5, 13.5)])
        case .note:
            return polygon([(1.5, 2.5), (14.5, 2.5), (8, 14.5)])
        case .milestone:
            return Path(CGRect(origin: p(0.5, 5.5), size: CGSize(width: 15 * s, height: 5 * s)))
        case .status:
            return Path(ellipseIn: CGRect(origin: p(4, 4), size: CGSize(width: 8 * s, height: 8 * s)))
        case .event:
            return polygon([(8, 0.8), (10.1, 5.6), (15.3, 6), (11.3, 9.4), (12.6, 14.6), (8, 11.8), (3.4, 14.6), (4.7, 9.4), (0.7, 6), (5.9, 5.6)])
        case .encounter:
            var path = Path(ellipseIn: CGRect(origin: p(4.5, 1.5), size: CGSize(width: 7 * s, height: 7 * s)))
            path.move(to: p(2, 15.5))
            path.addCurve(to: p(14, 15.5), control1: p(2, 8.5), control2: p(14, 8.5))
            path.closeSubpath()
            return path
        }
    }

    /// Fills (or strokes, when hollow) the marker into a graphics context; a deleted node gets a red cross.
    static func draw(_ type: NodeType, in r: CGRect, color: Color, hollow: Bool, deleted: Bool, context ctx: GraphicsContext) {
        let shape = path(type, in: r)
        if type == .status {
            ctx.fill(shape, with: .color(.aeBase))
            ctx.stroke(shape, with: .color(color), lineWidth: 2)
        } else if hollow {
            ctx.fill(shape, with: .color(.aeBase))
            ctx.stroke(shape, with: .color(color), lineWidth: 1.5)
        } else {
            ctx.fill(shape, with: .color(color))
        }
        if deleted {
            var cross = Path()
            cross.move(to: CGPoint(x: r.minX + 2, y: r.minY + 2)); cross.addLine(to: CGPoint(x: r.maxX - 2, y: r.maxY - 2))
            cross.move(to: CGPoint(x: r.maxX - 2, y: r.minY + 2)); cross.addLine(to: CGPoint(x: r.minX + 2, y: r.maxY - 2))
            ctx.stroke(cross, with: .color(.aeCritical), lineWidth: 2)
        }
    }
}

struct NodeMarker: View {
    let type: NodeType
    var color: Color = .secondary
    var hollow = false
    var deleted = false

    var body: some View {
        Canvas { ctx, size in
            NodeMarkerShape.draw(type, in: CGRect(origin: .zero, size: size), color: color, hollow: hollow, deleted: deleted, context: ctx)
        }
        .frame(width: 14, height: 14)
        .accessibilityHidden(true)
    }
}
