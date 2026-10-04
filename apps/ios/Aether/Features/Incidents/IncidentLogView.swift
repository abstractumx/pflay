import SwiftUI

// Incident log. Spec: product doc §5.7.
struct IncidentLogView: View {
    private var totalCost: Double { SampleData.incidents.reduce(0) { $0 + $1.cost } }

    var body: some View {
        List {
            Section {
                HStack {
                    VStack(alignment: .leading) {
                        Text("Incident cost").font(.aeFootnote).foregroundStyle(.secondary)
                        Text(totalCost, format: .currency(code: "EUR")).font(.aeNumericL)
                    }
                    Spacer()
                    StatusPill(status: .watch, text: "1 open")
                }
            }
            Section("Log") {
                ForEach(SampleData.incidents.sorted { $0.time > $1.time }) { incident in
                    HStack(alignment: .top, spacing: Space.s3) {
                        RoundedRectangle(cornerRadius: 2)
                            .fill(incident.severity.color)
                            .frame(width: 4)
                        VStack(alignment: .leading, spacing: Space.s1) {
                            Text(incident.kind.rawValue.uppercased()).font(.aeCaption).foregroundStyle(.secondary)
                            Text(incident.title).font(.aeHeadline)
                            Text("\(incident.time.formatted(.dateTime.day().month().hour().minute())) · \(incident.source)")
                                .font(.aeFootnote).foregroundStyle(.secondary)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: Space.s1) {
                            if incident.cost > 0 {
                                Text(incident.cost, format: .currency(code: "EUR")).font(.aeNumericM)
                            }
                            StatusPill(status: incident.resolved ? .onTime : .watch,
                                       text: incident.resolved ? "Resolved" : "Open")
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .navigationTitle("Incidents")
    }
}
