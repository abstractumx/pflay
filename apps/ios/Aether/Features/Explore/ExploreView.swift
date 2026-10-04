import SwiftUI

// Search and results. Spec: product doc §5.2–5.3.
struct ExploreView: View {
    enum Mode: String, CaseIterable { case all = "All", flights = "Flights", hotels = "Hotels", trains = "Trains", cars = "Cars" }

    @State private var query = "Milan to New York, late Oct, 2 nights"
    @State private var mode: Mode = .flights
    @State private var selectedDay = 21
    @State private var sort = 0

    // Sample price per day for October (euros).
    private let prices: [Int] = [612, 590, 655, 702, 688, 540, 520, 575, 610, 630, 598, 560, 505, 498,
                                 530, 620, 690, 710, 650, 600, 742, 760, 820, 780, 640, 590, 560, 610, 650, 700, 720]

    private var sortedFares: [SampleData.Fare] {
        switch sort {
        case 1: SampleData.fares.sorted { $0.fare + $0.extras < $1.fare + $1.extras }
        case 2: SampleData.fares.sorted { $0.co2 < $1.co2 }
        default: SampleData.fares
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: Space.s5) {
                HStack {
                    Image(systemName: "sparkle.magnifyingglass").foregroundStyle(Color.aeAccent)
                    TextField("Where to?", text: $query)
                }
                .padding(Space.s4)
                .background(Color.aeInset, in: RoundedRectangle(cornerRadius: Radius.control, style: .continuous))

                Picker("Mode", selection: $mode) {
                    ForEach(Mode.allCases, id: \.self) { Text($0.rawValue) }
                }
                .pickerStyle(.segmented)

                calendar
                alternative
                results
            }
            .padding(.horizontal, Space.screen)
            .padding(.vertical, Space.s4)
        }
        .background(Color.aeBase.ignoresSafeArea())
        .navigationTitle("Explore")
    }

    private var calendar: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            HStack {
                SectionLabel(text: "October · price calendar")
                StatusPill(status: .watch, text: "Likely to rise")
            }
            let sorted = prices.sorted()
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 4) {
                ForEach(prices.indices, id: \.self) { i in
                    let quintile = Double(sorted.firstIndex(of: prices[i]) ?? 0) / Double(prices.count)
                    VStack(spacing: 0) {
                        Text("\(i + 1)").font(.caption2.weight(.semibold))
                        Text("€\(prices[i])").font(.system(size: 9, design: .rounded)).monospacedDigit()
                    }
                    .frame(maxWidth: .infinity, minHeight: 38)
                    .background(Color.aeAccent.opacity(0.08 + 0.4 * (1 - quintile)),
                                in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .strokeBorder(selectedDay == i + 1 ? Color.aeAccent : .clear, lineWidth: 2))
                    .onTapGesture { withAnimation(Motion.snappy) { selectedDay = i + 1 } }
                    .sensoryFeedback(.selection, trigger: selectedDay)
                }
            }
            Text("Darker = cheaper. Forecast: prices for Oct 21 likely +€40 within 5 days (70% confidence).")
                .font(.aeFootnote).foregroundStyle(.secondary)
        }
        .glassCard()
    }

    private var alternative: some View {
        HStack(spacing: Space.s3) {
            Image(systemName: "wand.and.stars").font(.title2).foregroundStyle(Color.aeLive)
            VStack(alignment: .leading, spacing: 2) {
                Text("Smart alternative").font(.aeCaption).foregroundStyle(Color.aeLive)
                Text("Fly Oct 14: arrive same time, 33% cheaper, better on-time record.").font(.aeCallout)
            }
        }
        .glassCard(live: true)
    }

    private var results: some View {
        VStack(spacing: Space.s3) {
            Picker("Sort", selection: $sort) {
                Text("Best").tag(0)
                Text("True price").tag(1)
                Text("Greenest").tag(2)
            }
            .pickerStyle(.segmented)

            ForEach(sortedFares) { fare in
                VStack(alignment: .leading, spacing: Space.s2) {
                    HStack {
                        Text(fare.airline).font(.aeHeadline)
                        if let tag = fare.tag { StatusPill(status: .info, text: tag) }
                        Spacer()
                        Text(fare.fare + fare.extras, format: .currency(code: "EUR").precision(.fractionLength(0)))
                            .font(.aeNumericL)
                    }
                    Text("\(fare.times) · \(fare.duration) · \(fare.stops)").font(.aeCallout)
                    HStack(spacing: Space.s3) {
                        Label("\(fare.co2) kg", systemImage: "leaf.fill").foregroundStyle(Color.aeCarbon)
                        Label("\(fare.reliability)% on time", systemImage: "clock")
                        Spacer()
                        Text(fare.extras > 0 ? "incl. €\(Int(fare.extras)) bag + seat" : "bag + seat included")
                            .foregroundStyle(.secondary)
                    }
                    .font(.aeFootnote)
                }
                .glassCard()
            }
            .animation(Motion.smooth, value: sort)
        }
    }
}
