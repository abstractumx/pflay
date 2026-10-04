import SwiftUI

// Settings and preferences. Spec: product doc §5.9.
struct ProfileView: View {
    @State private var calmMode = false
    @State private var valueOfTime = 60.0
    @State private var gateAlerts = true
    @State private var delayThreshold = 30.0
    @State private var onDeviceAI = true

    var body: some View {
        Form {
            Section("Travel profile") {
                LabeledContent("Home airport", value: "MXP / LIN")
                LabeledContent("Seat", value: "Window, front")
                LabeledContent("Alliance", value: "SkyTeam")
            }
            Section {
                Stepper(value: $valueOfTime, in: 0...500, step: 10) {
                    LabeledContent("Value of time", value: "€\(Int(valueOfTime)) / h")
                }
            } footer: {
                Text("Used to calculate the cost of delays and to rank alternatives.")
            }
            Section("Alerts") {
                Toggle("Calm mode (critical only)", isOn: $calmMode)
                    .sensoryFeedback(.selection, trigger: calmMode)
                Toggle("Gate and platform changes", isOn: $gateAlerts)
                VStack(alignment: .leading) {
                    Text("Warn when delay risk exceeds \(Int(delayThreshold))%")
                    Slider(value: $delayThreshold, in: 10...80, step: 5)
                }
            }
            Section("Privacy") {
                Toggle("Personalization on device only", isOn: $onDeviceAI)
                Button("Export my data") {}
                Button("Delete account", role: .destructive) {}
            }
            Section("Devices") {
                LabeledContent("Apple Watch", value: "Connected")
                LabeledContent("CarPlay", value: "Off")
            }
        }
        .tint(.aeAccent)
        .navigationTitle("Profile")
    }
}
