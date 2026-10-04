import SwiftUI

// Travel Atlas. Spec: product doc §5.10.
struct AtlasView: View {
    @State private var year = 2026
    @State private var selected: (region: String, month: Int, days: Int)?

    private let regions = SampleData.atlas
    private let months = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]
    private var peak: Int { regions.flatMap(\.daysByMonth).max() ?? 1 }
    private var visited: Int { regions.reduce(0) { $0 + $1.visited } }
    private var total: Int { regions.reduce(0) { $0 + $1.total } }
    private var days: Int { regions.flatMap(\.daysByMonth).reduce(0, +) }

    var body: some View {
        ScrollView {
            VStack(spacing: Space.s5) {
                Picker("Year", selection: $year) {
                    Text("2024").tag(2024)
                    Text("2025").tag(2025)
                    Text("2026").tag(2026)
                    Text("All time").tag(0)
                }
                .pickerStyle(.segmented)
                .sensoryFeedback(.selection, trigger: year)

                stats
                heatmap
                if let selected {
                    Text("\(selected.region), \(Calendar.current.monthSymbols[selected.month]): \(selected.days) days")
                        .font(.aeCallout)
                        .glassCard(live: true)
                        .transition(.opacity)
                }
                progress
                Text("Illustrative sample data").font(.aeFootnote).foregroundStyle(.tertiary)
            }
            .padding(.horizontal, Space.screen)
            .padding(.vertical, Space.s4)
        }
        .background(Color.aeBase.ignoresSafeArea())
        .navigationTitle("Travel Atlas")
    }

    private var stats: some View {
        HStack(spacing: Space.s3) {
            stat("\(visited)", "of \(total) countries")
            stat("\(days)", "days abroad")
            stat("38", "flights")
        }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value).font(.aeNumericL)
            Text(label).font(.aeFootnote).foregroundStyle(.secondary)
        }
        .glassCard()
    }

    private var heatmap: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            SectionLabel(text: "Days per region, by month")
            Grid(horizontalSpacing: 3, verticalSpacing: 3) {
                GridRow {
                    Color.clear.gridCellUnsizedAxes([.horizontal, .vertical])
                    ForEach(months.indices, id: \.self) { m in
                        Text(months[m]).font(.caption2).foregroundStyle(.secondary)
                    }
                }
                ForEach(regions) { region in
                    GridRow {
                        Text(region.name).font(.aeFootnote).lineLimit(1).frame(width: 78, alignment: .leading)
                        ForEach(0..<12, id: \.self) { m in
                            let d = region.daysByMonth[m]
                            RoundedRectangle(cornerRadius: 4, style: .continuous)
                                .fill(d == 0 ? Color.aeInset : Color.aeAccent.opacity(0.2 + 0.8 * Double(d) / Double(peak)))
                                .aspectRatio(1, contentMode: .fit)
                                .onTapGesture {
                                    guard d > 0 else { return }
                                    Haptics.selection()
                                    withAnimation(Motion.snappy) { selected = (region.name, m, d) }
                                }
                                .accessibilityLabel("\(region.name), \(Calendar.current.monthSymbols[m]): \(d) days")
                        }
                    }
                }
            }
        }
        .glassCard()
    }

    private var progress: some View {
        VStack(alignment: .leading, spacing: Space.s3) {
            SectionLabel(text: "Countries visited")
            ForEach(regions) { region in
                VStack(alignment: .leading, spacing: Space.s1) {
                    HStack {
                        Text(region.name).font(.aeCallout)
                        Spacer()
                        Text("\(region.visited) / \(region.total)").font(.aeNumericM)
                    }
                    ProgressView(value: Double(region.visited), total: Double(region.total))
                        .tint(.aeAccent)
                }
            }
        }
        .glassCard()
    }
}
