import AVKit
import SwiftUI

// Expanded node: facts, time cost (non-cash) with its cash split, attachments, status history, media, person,
// where it came from, and deletion with a reason for manual nodes. Same as web `NodeDetail` in JourneyTimeline.tsx.
struct NodeDetailView: View {
    let node: JourneyNode
    @Environment(TripStore.self) private var store

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s3) {
            Divider().overlay(Color.aeSeparator)
            if let d = node.deleted {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Deleted at \(d.at.hhmm(in: node.zone)) · \(d.reason)").font(.aeFootnote.weight(.semibold))
                        .foregroundStyle(Color.aeCritical)
                    Text("Kept as a trace. It no longer counts in totals, costs or the incident log.")
                        .font(.caption2).foregroundStyle(.secondary)
                }
                .padding(Space.s3)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.aeCritical.opacity(0.08), in: RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
            }
            facts.opacity(node.isDeleted ? 0.5 : 1)
            if (node.waitMin ?? 0) > 0 { timeCostBox }
            if !node.attachments.isEmpty { AttachmentGallery(items: node.attachments) }
            statusHistory
            media
            if let person = node.person { personCard(person) }
            if let raw = node.origin, let origin = Origin(rawValue: raw), origin != .journey {
                Label("Written by \(origin.name)", systemImage: "square.and.pencil").font(.aeFootnote).foregroundStyle(.secondary)
            }
            if node.type == .incident && !node.isDeleted {
                NavigationLink {
                    IncidentLogView()
                } label: {
                    Label("Incident log · state, payer", systemImage: "exclamationmark.bubble").font(.aeFootnote)
                }
            }
            if node.manual && !node.isDeleted && !store.archived {
                DeleteNodeForm { reason in
                    Haptics.warning()
                    store.deleteNode(node.id, reason: reason)
                }
            }
            if !node.links.isEmpty { links }
        }
    }

    private var facts: some View {
        var rows: [(String, String)] = [("Local", node.localTime), ("UTC", node.utcTime), ("Place", node.place), ("Coords", node.coords)]
        if let w = node.weather { rows.append(("Weather", w)) }
        rows.append(("Source", node.source))
        if let b = store.branches.first(where: { $0.id == node.branch }) { rows.append(("Branch", "\(b.name) · \(b.status.rawValue)")) }
        if let c = node.cost, c != 0 { rows.append(("Cost Δ", "+" + euro(c))) }
        if let a = node.amount, a > 0 { rows.append(("Spend", euro(a, cents: true) + (node.category.map { " · \($0.rawValue)" } ?? ""))) }
        if node.pending == true { rows.append(("Sync", "Not in iCloud yet: sync is not built, kept in memory until the app quits")) }
        return LazyVGrid(columns: [GridItem(.flexible(), alignment: .topLeading), GridItem(.flexible(), alignment: .topLeading)],
                         alignment: .leading, spacing: Space.s2) {
            ForEach(rows, id: \.0) { row in
                VStack(alignment: .leading, spacing: 1) {
                    Text(row.0.uppercased()).font(.caption2.weight(.medium)).tracking(0.4).foregroundStyle(.tertiary)
                    Text(row.1).font(.aeFootnote.monospacedDigit())
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private var timeCostBox: some View {
        let p = store.pricing
        let rate = rateFor(node, rates: p.rates, tripType: p.tripType)
        let branchCash = node.branch.map { b in store.nodes.filter { $0.branch == b && $0.id != node.id && isCash($0) } } ?? []
        return VStack(alignment: .leading, spacing: Space.s2) {
            Label("Time cost · non-cash", systemImage: "timer").font(.aeCaption).foregroundStyle(Color.aeWatch)
            HStack(alignment: .firstTextBaseline, spacing: Space.s2) {
                Text(euro(Double(timeCost(minutes: node.waitMin ?? 0, rate: rate)))).font(.aeNumericM).foregroundStyle(Color.aeWatch)
                Text("\(node.waitMin ?? 0) min × \(euro(rate))/h").font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            if !branchCash.isEmpty || (node.amount ?? 0) > 0 {
                Text(splitText(branchCash)).font(.aeFootnote).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if !store.archived {
                Picker("Rate for this node", selection: rateBinding) {
                    Text("Profile rate (\(euro(profileRate))/h)").tag(Double?.none)
                    Text("Work \(euro(p.rates.work))/h").tag(Double?.some(p.rates.work))
                    Text("Leisure \(euro(p.rates.leisure))/h").tag(Double?.some(p.rates.leisure))
                    Text("Night \(euro(p.rates.night))/h").tag(Double?.some(p.rates.night))
                    Text("No time cost").tag(Double?.some(0))
                }
                .pickerStyle(.menu)
                .font(.aeFootnote)
            }
        }
        .padding(Space.s3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.aeWatch.opacity(0.08), in: RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
    }

    private var profileRate: Double {
        var plain = node
        plain.rateOverride = nil
        return rateFor(plain, rates: store.pricing.rates, tripType: store.pricing.tripType)
    }

    private var rateBinding: Binding<Double?> {
        Binding(get: { node.rateOverride }, set: { value in
            Haptics.selection()
            store.updateNode(node.id) { $0.rateOverride = value }
        })
    }

    private func splitText(_ cash: [JourneyNode]) -> String {
        var s = "Split: time stays on this node."
        if let a = node.amount, a > 0 { s += " Cash on this node: \(euro(a))." }
        for c in cash { s += " Cash on \(c.title): \(euro(c.amount ?? 0))." }
        return s
    }

    @ViewBuilder private var statusHistory: some View {
        let changes = store.nodes.filter { $0.statusOf == node.id }
        if !changes.isEmpty {
            VStack(alignment: .leading, spacing: Space.s1) {
                Text("STATUS HISTORY · NOT INCIDENTS").font(.caption2.weight(.medium)).tracking(0.4).foregroundStyle(.tertiary)
                ForEach(changes) { c in
                    HStack(spacing: Space.s2) {
                        Text(c.localTime).font(.aeFootnote.monospacedDigit()).foregroundStyle(.secondary)
                        Text(c.title).font(.aeFootnote)
                        Spacer()
                        Text(c.source).font(.caption2).foregroundStyle(.tertiary)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .padding(Space.s3)
            .overlay(RoundedRectangle(cornerRadius: Radius.chip, style: .continuous).strokeBorder(Color.aeSeparator))
        }
    }

    @ViewBuilder private var media: some View {
        if let m = node.media {
            switch m.kind {
            case .photo:
                ZStack(alignment: .bottomLeading) {
                    LinearGradient(colors: [Color.aeInset, Color.aeElevated], startPoint: .topLeading, endPoint: .bottomTrailing)
                    Label(m.label, systemImage: "photo").font(.caption2).foregroundStyle(.secondary).padding(Space.s2)
                }
                .frame(height: 120)
                .clipShape(RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
                .accessibilityElement(children: .combine)
            case .voice:
                HStack(spacing: Space.s2) {
                    Image(systemName: "waveform").foregroundStyle(Color.aeAccent)
                    Text(m.label).font(.aeFootnote)
                    Spacer()
                    Text(m.duration ?? "").font(.aeFootnote.monospacedDigit()).foregroundStyle(.secondary)
                }
                .padding(Space.s3)
                .background(Color.aeInset, in: RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Voice memo, \(m.label), \(m.duration ?? "")")
            }
        }
    }

    private func personCard(_ p: JourneyNode.Person) -> some View {
        HStack(alignment: .top, spacing: Space.s3) {
            Text(initials(p.name)).font(.aeFootnote.weight(.semibold))
                .frame(width: 40, height: 40)
                .background(Color.aeInset, in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(p.name).font(.aeHeadline)
                Text(p.role).font(.aeFootnote).foregroundStyle(.secondary)
                Text(p.context).font(.aeFootnote)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var links: some View {
        FlowLayout(spacing: Space.s1) {
            Text("LINKED").font(.caption2.weight(.medium)).tracking(0.4).foregroundStyle(.tertiary)
            ForEach(node.links, id: \.self) { l in
                Label(l.rawValue, systemImage: l.symbol)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, Space.s2).padding(.vertical, 3)
                    .overlay(Capsule().strokeBorder(Color.aeSeparator))
            }
        }
    }
}

/// Delete asks for a reason; the node stays on the timeline, struck through, and leaves every total.
struct DeleteNodeForm: View {
    let onDelete: (String) -> Void
    @State private var open = false
    @State private var reason = ""
    private let reasons = ["Added by mistake", "Duplicate", "Wrong time or place", "Merged into another node"]

    private var trimmed: String { reason.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        if !open {
            Button(role: .destructive) {
                Haptics.selection()
                open = true
            } label: {
                Label("Delete node", systemImage: "trash")
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
        } else {
            VStack(alignment: .leading, spacing: Space.s2) {
                Text("Why are you deleting it? The node stays on the timeline, struck through, with this reason.")
                    .font(.aeFootnote)
                FlowLayout(spacing: Space.s1) {
                    ForEach(reasons, id: \.self) { r in
                        ChipButton(title: r, selected: reason == r) { reason = r }
                    }
                }
                TextField("Or write the reason", text: $reason)
                    .textFieldStyle(.roundedBorder)
                    .font(.aeFootnote)
                HStack(spacing: Space.s2) {
                    Button(role: .destructive) {
                        onDelete(trimmed)
                    } label: {
                        Label("Delete with reason", systemImage: "trash.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.aeCritical)
                    .disabled(trimmed.count < 3)
                    Button("Cancel") {
                        open = false
                        reason = ""
                    }
                    .buttonStyle(.bordered)
                }
                .controlSize(.small)
            }
            .padding(Space.s3)
            .background(Color.aeCritical.opacity(0.08), in: RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
        }
    }
}

// MARK: - Attachments

struct AttachmentThumb: View {
    let item: JourneyNode.Attachment
    var size = CGSize(width: 80, height: 64)

    var body: some View {
        Group {
            if item.kind == .photo, let image = thumbnail {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                ZStack {
                    Color.aeInset
                    Image(systemName: item.kind == .video ? "film" : "photo").foregroundStyle(.secondary)
                }
            }
        }
        .frame(width: size.width, height: size.height)
        .clipShape(RoundedRectangle(cornerRadius: Radius.chip / 2, style: .continuous))
        .accessibilityLabel("\(item.kind == .video ? "Video" : "Photo") \(item.name)")
    }

    private var thumbnail: UIImage? {
        guard let url = URL(string: item.asset), let image = UIImage(contentsOfFile: url.path) else { return nil }
        return image.preparingThumbnail(of: CGSize(width: size.width * 3, height: size.height * 3)) ?? image
    }
}

private struct AttachmentGallery: View {
    let items: [JourneyNode.Attachment]
    @State private var open: JourneyNode.Attachment?

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s1) {
            Label("Attachments · \(items.count)", systemImage: "paperclip").font(.caption2).foregroundStyle(.tertiary)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Space.s2) {
                    ForEach(items) { a in
                        Button { open = a } label: { AttachmentThumb(item: a, size: CGSize(width: 140, height: 100)) }
                            .buttonStyle(.plain)
                    }
                }
            }
        }
        .sheet(item: $open) { a in
            NavigationStack {
                Group {
                    if let url = URL(string: a.asset) {
                        if a.kind == .video {
                            VideoPlayer(player: AVPlayer(url: url))
                        } else if let image = UIImage(contentsOfFile: url.path) {
                            Image(uiImage: image).resizable().scaledToFit()
                        }
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.aeBase)
                .navigationTitle(a.name)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { Button("Done") { open = nil } }
            }
        }
    }
}
