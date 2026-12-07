import SwiftUI

@main
struct PFLAYApp: App {
    /// The one trip store: every screen reads the Journey Timeline from it (guide §5.1).
    @State private var store = TripStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(.aeAccent)
        }
    }
}

struct RootView: View {
    enum TabID: Hashable { case explore, trips, wallet, insights, profile }
    /// Screens pushed on the Trips stack. The full `Router` with deep links comes later (guide §9.2, §9.3).
    enum TripRoute: Hashable { case journey(focus: String?), cost, incidents }
    @State private var tab: TabID = .trips
    @State private var tripsPath: [TripRoute] = DebugLaunch.tripsPath

    var body: some View {
        TabView(selection: $tab) {
            Tab("Explore", systemImage: "magnifyingglass", value: .explore) {
                NavigationStack { ExploreView() }
            }
            Tab("Trips", systemImage: "airplane.circle.fill", value: .trips) {
                NavigationStack(path: $tripsPath) {
                    CommandCenterView()
                        .navigationDestination(for: TripRoute.self) { route in
                            switch route {
                            case .journey(let focus): JourneyView(focus: focus)
                            case .cost: CostDashboardView()
                            case .incidents: IncidentLogView()
                            }
                        }
                }
            }
            Tab("Wallet", systemImage: "wallet.pass.fill", value: .wallet) {
                NavigationStack { WalletView() }
            }
            Tab("Insights", systemImage: "chart.xyaxis.line", value: .insights) {
                NavigationStack { InsightsView() }
            }
            Tab("Profile", systemImage: "person.crop.circle", value: .profile) {
                NavigationStack { ProfileView() }
            }
        }
        .sensoryFeedback(.selection, trigger: tab)
    }
}

/// Debug builds only: open a trip screen at launch for simulator screenshots, since there is no UI test target yet.
/// `xcrun simctl launch booted app.pflay.ios -open journey -focus n4` (also `cost`, `incidents`).
enum DebugLaunch {
    static var tripsPath: [RootView.TripRoute] {
        #if DEBUG
        let args = UserDefaults.standard
        switch args.string(forKey: "open") {
        case "journey": return [.journey(focus: args.string(forKey: "focus"))]
        case "cost": return [.cost]
        case "incidents": return [.incidents]
        default: return []
        }
        #else
        return []
        #endif
    }
}

#Preview {
    RootView()
        .environment(TripStore())
        .preferredColorScheme(.dark)
}
