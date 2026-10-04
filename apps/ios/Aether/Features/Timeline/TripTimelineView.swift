import SwiftUI

// Vertical live trip timeline. Spec: product doc §5.5.
struct TripTimelineView: View {
    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                ForEach(Array(SampleData.timeline.enumerated()), id: \.element.id) { index, event in
                    TimelineNodeRow(event: event, isLast: index == SampleData.timeline.count - 1)
                }
            }
            .padding(.horizontal, Space.screen)
            .padding(.vertical, Space.s4)
        }
        .background(Color.aeBase.ignoresSafeArea())
        .navigationTitle("Live timeline")
    }
}

struct TimelineNodeRow: View {
    let event: TimelineEvent
    let isLast: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false

    var body: some View {
        HStack(alignment: .top, spacing: Space.s3) {
            Text(event.time, format: .dateTime.hour().minute())
                .font(.aeNumericM)
                .foregroundStyle(event.state == .done ? .secondary : .primary)
                .frame(width: 56, alignment: .trailing)
                .padding(.top, Space.s4)

            VStack(spacing: 0) {
                node.padding(.top, Space.s4 + 4)
                if !isLast {
                    Rectangle()
                        .fill(event.state == .done ? Color.aeAccent : Color.secondary.opacity(0.3))
                        .frame(width: 2)
                }
            }
            .frame(width: 16)

            VStack(alignment: .leading, spacing: Space.s1) {
                HStack {
                    Label(event.title, systemImage: event.symbol).font(.aeHeadline)
                    Spacer()
                    if let status = event.status { StatusPill(status: status) }
                }
                Text(event.subtitle).font(.aeFootnote).foregroundStyle(.secondary)
            }
            .glassCard(live: event.state == .now)
            .opacity(event.state == .done ? 0.6 : 1)
            .padding(.bottom, Space.s3)
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var node: some View {
        switch event.state {
        case .done:
            Circle().fill(Color.aeAccent).frame(width: 12, height: 12)
        case .now:
            Circle().fill(Color.aeLive).frame(width: 14, height: 14)
                .background(Circle().fill(Color.aeLive.opacity(0.35)).scaleEffect(pulse ? 2.2 : 1))
                .onAppear {
                    guard !reduceMotion else { return }
                    withAnimation(.easeOut(duration: 1.4).repeatForever(autoreverses: false)) { pulse = true }
                }
        case .upcoming:
            Circle().strokeBorder(Color.secondary, lineWidth: 2).frame(width: 12, height: 12)
        }
    }
}
