import SwiftUI

struct WalletView: View {
    var body: some View {
        List {
            Section("Bookings") {
                row("airplane", "AZ 610 · MXP → JFK", "Boarding pass ready")
                row("bed.double.fill", "The Greenwich · 2 nights", "Digital key from 15:00")
                row("car.fill", "Blacklane · JFK pickup", "Confirmed")
            }
            Section("Documents · end-to-end encrypted") {
                row("person.text.rectangle", "Passport", "Valid until Mar 2031")
                row("checkmark.seal", "ESTA", "Approved · valid until Jun 2027")
                row("cross.case", "Travel insurance", "Allianz · policy 88-2201")
            }
            Section("Loyalty") {
                row("star.circle", "ITA Volare", "Executive · 42,180 pts")
                row("star.circle", "Marriott Bonvoy", "Gold · 18,400 pts")
            }
        }
        .navigationTitle("Wallet")
    }

    private func row(_ symbol: String, _ title: String, _ detail: String) -> some View {
        HStack(spacing: Space.s3) {
            Image(systemName: symbol).foregroundStyle(Color.aeAccent).frame(width: 28)
            VStack(alignment: .leading) {
                Text(title)
                Text(detail).font(.aeFootnote).foregroundStyle(.secondary)
            }
        }
    }
}
