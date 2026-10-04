import SwiftUI

struct InsightsView: View {
    var body: some View {
        ScrollView {
            VStack(spacing: Space.s4) {
                NavigationLink {
                    AtlasView()
                } label: {
                    HStack(spacing: Space.s3) {
                        Image(systemName: "globe.europe.africa.fill").font(.largeTitle).foregroundStyle(Color.aeLive)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Travel Atlas").font(.aeTitle2).foregroundStyle(.primary)
                            Text("23 of 195 countries · 120 days abroad").font(.aeFootnote).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                    }
                    .glassCard(live: true)
                }
                HStack(spacing: Space.s3) {
                    tile("Efficiency", "82", "/100", .aeOnTime)
                    tile("Spend 2026", "€14.2k", "", .primary)
                }
                HStack(spacing: Space.s3) {
                    tile("Carbon", "4.1 t", "CO₂e", .aeCarbon)
                    tile("Delays", "6h 40m", "total", .aeDelayed)
                }
            }
            .padding(.horizontal, Space.screen)
            .padding(.vertical, Space.s4)
        }
        .background(Color.aeBase.ignoresSafeArea())
        .navigationTitle("Insights")
    }

    private func tile(_ title: String, _ value: String, _ unit: String, _ tint: Color) -> some View {
        VStack(alignment: .leading, spacing: Space.s1) {
            Text(title).font(.aeFootnote).foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text(value).font(.aeNumericL).foregroundStyle(tint)
                Text(unit).font(.aeFootnote).foregroundStyle(.secondary)
            }
        }
        .glassCard()
        .accessibilityElement(children: .combine)
    }
}
