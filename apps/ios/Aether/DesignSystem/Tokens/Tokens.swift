import SwiftUI
import UIKit

// Aether design tokens. Spec: product doc §4.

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
}
