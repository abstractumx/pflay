import SwiftUI

struct LiveCard: Identifiable {
    let id = UUID()
    var title: String
    var symbol: String
    var status: Status
    var primary: String
    var impact: String
    var source: String
    var detail: [(String, String)] = []
    var live = false
}

struct TimelineEvent: Identifiable {
    enum State { case done, now, upcoming }
    let id = UUID()
    var time: Date
    var title: String
    var subtitle: String
    var symbol: String
    var state: State
    var status: Status? = nil
}

struct Incident: Identifiable {
    enum Kind: String, CaseIterable { case delay = "Delay", gate = "Gate change", baggage = "Baggage", hotel = "Hotel", other = "Other" }
    let id = UUID()
    var kind: Kind
    var title: String
    var time: Date
    var cost: Double
    var resolved: Bool
    var source: String
    var severity: Status
}

struct Expense: Identifiable {
    enum Category: String, CaseIterable {
        case flight = "Flight", hotel = "Hotel", food = "Food", transport = "Transport", unexpected = "Unexpected"
        var color: Color {
            switch self {
            case .flight: .aeAccent
            case .hotel: .indigo
            case .food: .teal
            case .transport: .purple
            case .unexpected: .orange
            }
        }
        var symbol: String {
            switch self {
            case .flight: "airplane"
            case .hotel: "bed.double.fill"
            case .food: "fork.knife"
            case .transport: "car.fill"
            case .unexpected: "exclamationmark.triangle.fill"
            }
        }
    }
    let id = UUID()
    var category: Category
    var title: String
    var amount: Double
    var time: Date
}

struct Message: Identifiable, Equatable {
    enum Author: Equatable { case guest, staff(name: String, role: String) }
    let id = UUID()
    var author: Author
    var text: String
    var time: Date
}

struct StayRequest: Identifiable {
    enum State: String { case requested = "Requested", accepted = "Accepted", declined = "Declined", done = "Done" }
    let id = UUID()
    var title: String
    var symbol: String
    var price: Double?
    var state: State
}

struct AtlasRegion: Identifiable {
    let id: String
    var name: String
    var visited: Int
    var total: Int
    var daysByMonth: [Int] // 12 values
}
