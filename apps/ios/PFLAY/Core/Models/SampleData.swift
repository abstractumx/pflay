import Foundation

// Illustrative sample data used until the backend exists. The trip's Journey Timeline (the record) is in
// SampleJourney.swift and only seeds `TripStore`; what is left here feeds screens not yet ported to the store.
enum SampleData {
    static let now = Date()
    static func at(_ minutes: Double) -> Date { now.addingTimeInterval(minutes * 60) }

    static let tripName = "New York Summit"
    static let leg = "MXP → JFK · Leg 2 of 5"

    static let cards: [LiveCard] = [
        LiveCard(key: "flight", title: "Flight AZ 610", symbol: "airplane", status: .watch, primary: "Gate B38",
                 impact: "Delay risk 34% · connection safe", source: "Cirium · 12s ago",
                 detail: [("Departs", "14:35"), ("Arrives", "17:20 local"), ("Aircraft", "A330-900"), ("Seat", "4A")],
                 live: true),
        LiveCard(key: "weather", title: "Weather", symbol: "cloud.sun.fill", status: .onTime, primary: "JFK 14°",
                 impact: "Impact score 2/10", source: "WeatherKit · 4m ago",
                 detail: [("Milan", "19° clear"), ("En route", "Light chop over Atlantic"), ("New York", "14° showers 18:00")]),
        LiveCard(key: "bags", title: "Bags", symbol: "suitcase.rolling.fill", status: .onTime, primary: "1 checked",
                 impact: "Loaded on AZ 610", source: "Airline · 6m ago",
                 detail: [("Tag", "AZ 482 913"), ("Weight", "21.4 kg"), ("AirTag", "Linked")]),
        LiveCard(key: "hotel", title: "Hotel", symbol: "bed.double.fill", status: .info, primary: "Check-in 15:00",
                 impact: "Late arrival noted by front desk", source: "The Greenwich · 1h ago",
                 detail: [("Room", "Assigned at arrival"), ("Digital key", "Available at 15:00")]),
        LiveCard(key: "ground", title: "Ground", symbol: "car.fill", status: .onTime, primary: "Pickup 17:55",
                 impact: "Driver tracks your flight", source: "Blacklane · 20m ago",
                 detail: [("Meeting point", "Terminal 1 arrivals"), ("Drive", "≈ 55 min")]),
        LiveCard(key: "cost", title: "Trip cost", symbol: "eurosign.circle.fill", status: .watch, primary: "€1,972",
                 impact: "+7.2% vs €1,840 estimate", source: "Wallet · live",
                 detail: [("Biggest variance", "Food +€64"), ("Incidents", "€47")]),
    ]

    static let staff = [
        ("Giulia Conti", "Manager"), ("Marcus Hill", "Front desk"), ("Ana Ruiz", "Concierge"),
    ]

    static let messages: [Message] = [
        Message(author: .staff(name: "Marcus Hill", role: "Front desk"),
                text: "Welcome! Your room will be ready from 15:00. Wi-Fi details are pinned above.", time: at(-1500)),
        Message(author: .guest, text: "Thanks! Any chance of an early check-in around 12:00?", time: at(-1460)),
        Message(author: .staff(name: "Giulia Conti", role: "Manager"),
                text: "We're fully booked last night, so I can't promise early. I've added a request and will confirm on the day.",
                time: at(-1440)),
    ]

    static let requests: [StayRequest] = [
        StayRequest(title: "Late check-in after 23:00", symbol: "moon.fill", price: nil, state: .accepted),
        StayRequest(title: "Airport pickup", symbol: "car.fill", price: 69, state: .done),
        StayRequest(title: "Extra pillows", symbol: "bed.double", price: nil, state: .requested),
    ]

    static let pinned: [(String, String)] = [
        ("wifi", "Greenwich-Guest · tribeca2026"), ("key.fill", "Digital key from 15:00"), ("clock", "Checkout 11:00"),
    ]

    static let atlas: [AtlasRegion] = [
        AtlasRegion(id: "eu", name: "Europe", visited: 12, total: 44, daysByMonth: [4, 6, 3, 8, 5, 10, 12, 0, 7, 4, 3, 6]),
        AtlasRegion(id: "as", name: "Asia", visited: 5, total: 48, daysByMonth: [0, 0, 9, 0, 0, 0, 0, 0, 0, 14, 0, 0]),
        AtlasRegion(id: "na", name: "N. America", visited: 3, total: 23, daysByMonth: [0, 0, 0, 0, 6, 0, 0, 0, 5, 0, 0, 4]),
        AtlasRegion(id: "sa", name: "S. America", visited: 2, total: 12, daysByMonth: [0, 0, 0, 0, 0, 0, 0, 11, 0, 0, 0, 0]),
        AtlasRegion(id: "af", name: "Africa", visited: 1, total: 54, daysByMonth: [0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0]),
        AtlasRegion(id: "oc", name: "Oceania", visited: 0, total: 14, daysByMonth: Array(repeating: 0, count: 12)),
    ]

    struct Fare: Identifiable {
        let id = UUID()
        var airline: String
        var times: String
        var duration: String
        var stops: String
        var fare: Double
        var extras: Double
        var co2: Int
        var reliability: Int
        var tag: String?
    }

    static let fares: [Fare] = [
        Fare(airline: "ITA Airways", times: "14:35 – 17:20", duration: "8h 45m", stops: "Nonstop", fare: 742, extras: 0, co2: 612, reliability: 81, tag: "Best"),
        Fare(airline: "Delta", times: "10:05 – 13:15", duration: "9h 10m", stops: "Nonstop", fare: 689, extras: 85, co2: 640, reliability: 86, tag: nil),
        Fare(airline: "Emirates", times: "16:00 – 19:05", duration: "9h 05m", stops: "Nonstop", fare: 812, extras: 0, co2: 598, reliability: 90, tag: "Greenest"),
        Fare(airline: "Lufthansa", times: "07:10 – 13:40", duration: "12h 30m", stops: "1 stop FRA", fare: 498, extras: 70, co2: 780, reliability: 78, tag: "Cheapest"),
    ]
}
