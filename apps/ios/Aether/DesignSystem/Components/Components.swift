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
            .font(.aeCaption)
            .foregroundStyle(status.color)
            .padding(.horizontal, Space.s2)
            .padding(.vertical, Space.s1)
            .background(status.color.opacity(0.16), in: Capsule())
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
