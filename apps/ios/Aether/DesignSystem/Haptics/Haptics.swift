import UIKit

// Haptic severity scale. Spec: product doc §6.
enum Haptics {
    static func critical() {
        UINotificationFeedbackGenerator().notificationOccurred(.error)
        let heavy = UIImpactFeedbackGenerator(style: .heavy)
        heavy.impactOccurred()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { heavy.impactOccurred() }
    }

    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func light() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func selection() { UISelectionFeedbackGenerator().selectionChanged() }
}
