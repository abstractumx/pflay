import SwiftUI

// A live status card on the Command Center. `key` lets the store-derived values (gate, trip cost) find their card.
struct LiveCard: Identifiable {
    let id = UUID()
    var key: String
    var title: String
    var symbol: String
    var status: Status
    var primary: String
    var impact: String
    var source: String
    var detail: [(String, String)] = []
    var live = false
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
