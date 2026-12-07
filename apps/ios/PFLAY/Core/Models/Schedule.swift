import Foundation

// Committed times of the sample trip, ported from web `apps/web/src/lib/schedule.ts`.
// Every countdown, gap and wait derives from here so the screens cannot drift apart. Walk times are
// sample Apple Maps estimates; live ETAs need `MKDirections`.
enum Schedule {
    static let milan = TimeZone(identifier: "Europe/Rome")!
    static let newYork = TimeZone(identifier: "America/New_York")!

    /// The sample trip day (web `asOf`).
    static let tripDay = DateComponents(year: 2026, month: 10, day: 21)

    /// A local "HH:MM" on the trip day in `zone`.
    static func local(_ hhmm: String, _ zone: TimeZone = milan) -> Date {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = zone
        var c = tripDay
        c.hour = Int(hhmm.prefix(2))
        c.minute = Int(hhmm.suffix(2))
        return cal.date(from: c)!
    }

    /// The trip clock starts here when the store is created (web `sched.now`).
    static let now = local("11:42")
    static let securityCleared = local("09:48")
    static let boarding = local("14:05")
    static let gateClose = local("14:20")
    static let departure = local("14:35")
    /// Gate cut-off before boarding: the minimum of the current free-time gap (web `tripGaps` g1).
    static let gateCutoffMin = 15

    struct Gate { var distanceM: Int; var walkMin: Int; var bearing: String }
    static let gates: [String: Gate] = [
        "B38": Gate(distanceM: 326, walkMin: 7, bearing: "332°"),
        "B42": Gate(distanceM: 412, walkMin: 9, bearing: "047°"),
    ]
    static func gate(_ id: String) -> Gate { gates[id] ?? gates["B38"]! }

    static func minutes(from a: Date, to b: Date) -> Int { Int(b.timeIntervalSince(a) / 60) }
    /// 11:42 → 14:05 = 143.
    static let boardingInMinutes = minutes(from: now, to: boarding)
    /// 09:48 → 11:42 = 114: the airside wait at the moment the trip clock starts.
    static let airsideWaitMinutes = minutes(from: securityCleared, to: now)
}
