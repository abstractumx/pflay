import SwiftUI

@main
struct AetherApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
                .tint(.aeAccent)
        }
    }
}

struct RootView: View {
    enum TabID: Hashable { case explore, trips, wallet, insights, profile }
    @State private var tab: TabID = .trips

    var body: some View {
        TabView(selection: $tab) {
            Tab("Explore", systemImage: "magnifyingglass", value: .explore) {
                NavigationStack { ExploreView() }
            }
            Tab("Trips", systemImage: "airplane.circle.fill", value: .trips) {
                NavigationStack { CommandCenterView() }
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

#Preview {
    RootView().preferredColorScheme(.dark)
}
