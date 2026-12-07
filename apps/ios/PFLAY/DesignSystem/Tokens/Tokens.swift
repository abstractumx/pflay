import SwiftUI
import UIKit

// PFLAY design tokens. Spec: product doc §4.

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }

    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255,
                           green: CGFloat((hex >> 8) & 0xFF) / 255,
                           blue: CGFloat(hex & 0xFF) / 255,
                           alpha: 1)
        })
    }

    // Backgrounds
    static let aeBase = Color(light: 0xFFFFFF, dark: 0x0A0A0B)
    static let aeElevated = Color(light: 0xF5F5F7, dark: 0x141416)
    static let aeInset = Color(light: 0xEBEBF0, dark: 0x1C1C1E)

    // Accent
    static let aeAccent = Color(light: 0x007AFF, dark: 0x0A84FF)
    static let aeLive = Color(light: 0x0A84FF, dark: 0x64D2FF)

    // Semantic status
    static let aeOnTime = Color.green
    static let aeWatch = Color.yellow
    static let aeDelayed = Color.orange
    static let aeCritical = Color.red
    static let aeInfo = Color.indigo
    static let aeCarbon = Color.mint

    // 0.5 pt hairlines: white 10% in dark, black 10% in light.
    static let aeSeparator = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.1) : UIColor(white: 0, alpha: 0.1)
    })

    /// Deviation branches on the Journey Timeline stay the watch yellow, whatever the phase.
    static let aeBranch = Color.aeWatch
}

// Journey Timeline phase colors (trunk, markers, phase headers), same hex as web `phaseColor`. Spec: §5.12.
extension PhaseID {
    var color: Color {
        switch self {
        case .plan: Color(hex: 0xA1A1AA)
        case .pack: Color(hex: 0x63E6E2)
        case .preflight: Color(hex: 0x5AC8FA)
        case .flight: Color(hex: 0x0A84FF)
        case .arrival: Color(hex: 0xBF5AF2)
        case .ontrip: Color(hex: 0x30D158)
        case .prereturn: Color(hex: 0xFF9F0A)
        case .returnLeg: Color(hex: 0xFF375F)
        case .close: Color(hex: 0x8E8CFF)
        }
    }
}

// Cost categories (§5.6): color and symbol, after web `categories` in `lib/data.ts`.
extension CostCategory {
    var color: Color {
        switch self {
        case .flight: .aeAccent
        case .hotel: .aeInfo
        case .food: .teal
        case .transport: .purple
        case .unexpected: .aeDelayed
        case .activities: Color(hex: 0xD4A373)
        case .services: Color(hex: 0x7FB8A4)
        case .trains: Color(hex: 0xE0904F)
        case .art: Color(hex: 0xC084FC)
        }
    }

    var symbol: String {
        switch self {
        case .flight: "airplane"
        case .hotel: "bed.double.fill"
        case .food: "fork.knife"
        case .transport: "car.fill"
        case .unexpected: "exclamationmark.triangle.fill"
        case .activities: "ticket.fill"
        case .services: "washer.fill"
        case .trains: "tram.fill"
        case .art: "paintpalette.fill"
        }
    }
}

// Incident pills (§5.7): status for severity, impact and claim state. Always shown with label + symbol.
extension IncidentInfo.Severity {
    var status: Status {
        switch self {
        case .low: .info
        case .medium: .watch
        case .high, .critical: .critical
        }
    }
}

extension IncidentInfo.Impact {
    var status: Status {
        switch self {
        case .safe: .onTime
        case .tight: .watch
        case .blocked: .critical
        }
    }
}

extension Font {
    static let aeHero = Font.system(.largeTitle, design: .default).weight(.semibold)
    static let aeTitle1 = Font.system(.title, design: .default).weight(.semibold)
    static let aeTitle2 = Font.system(.title2, design: .default).weight(.semibold)
    static let aeHeadline = Font.system(.headline)
    static let aeBody = Font.system(.body)
    static let aeCallout = Font.system(.callout)
    static let aeFootnote = Font.system(.footnote)
    static let aeCaption = Font.system(.caption).weight(.medium)

    static let aeNumericXL = Font.system(size: 48, weight: .semibold, design: .rounded).monospacedDigit()
    static let aeNumericL = Font.system(.title, design: .rounded).weight(.medium).monospacedDigit()
    static let aeNumericM = Font.system(.body, design: .rounded).weight(.medium).monospacedDigit()
}

enum Space {
    static let s1: CGFloat = 4
    static let s2: CGFloat = 8
    static let s3: CGFloat = 12
    static let s4: CGFloat = 16
    static let s5: CGFloat = 24
    static let s6: CGFloat = 32
    static let s7: CGFloat = 48
    static let s8: CGFloat = 64
    static let screen: CGFloat = 20
}

enum Radius {
    static let card: CGFloat = 24
    static let sheet: CGFloat = 32
    static let control: CGFloat = 14
    static let chip: CGFloat = 10
}

enum Motion {
    static let snappy = Animation.spring(response: 0.3, dampingFraction: 0.85)
    static let smooth = Animation.spring(response: 0.45, dampingFraction: 0.9)
    static let bouncy = Animation.spring(response: 0.5, dampingFraction: 0.7)

    /// The spring, or a 0.2 s crossfade when Reduce Motion is on (§4 reduceMotion).
    static func adaptive(_ animation: Animation, reduce: Bool) -> Animation { reduce ? .easeInOut(duration: 0.2) : animation }
}
