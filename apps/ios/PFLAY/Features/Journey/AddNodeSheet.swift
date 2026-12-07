import CoreTransferable
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

// Now line form: the traveller adds a manual node (note, expense, encounter, incident, milestone, transit) with
// optional photos or videos. Same as web `AddNodeForm` in JourneyTimeline.tsx. Attachments are copied into the app's
// temporary folder; nothing is uploaded (CloudKit stores them as CKAssets later).
struct AddNodeSheet: View {
    let onSaved: (String) -> Void
    @Environment(TripStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var type: NodeType = .note
    @State private var title = ""
    @State private var notes = ""
    @State private var time = Schedule.now
    @State private var place = "Lounge Pergolesi · Malpensa T1"
    @State private var amount: Double = 0
    @State private var picked: [PhotosPickerItem] = []
    @State private var attachments: [JourneyNode.Attachment] = []
    @State private var loading = false
    @State private var error: String?

    private let types: [NodeType] = [.note, .expense, .encounter, .incident, .milestone, .transit]
    private var takesAmount: Bool { type == .expense || type == .incident }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    FlowLayout(spacing: Space.s2) {
                        ForEach(types, id: \.self) { t in
                            ChipButton(title: t.label, selected: type == t, action: {
                                Haptics.selection()
                                type = t
                            }, leading: {
                                NodeMarker(type: t, color: type == t ? .aeAccent : .secondary)
                            })
                        }
                    }
                    .padding(.vertical, Space.s1)
                } header: {
                    Text("Type")
                } footer: {
                    Text("Manual nodes can be deleted later, with a reason.")
                }

                Section("What happened") {
                    TextField("Title", text: $title)
                        .onChange(of: title) { error = nil }
                    DatePicker("Time (Milan)", selection: $time, in: Schedule.local("00:00")...store.clockNow(),
                               displayedComponents: .hourAndMinute)
                        .environment(\.timeZone, Schedule.milan)
                        .onChange(of: time) { error = nil }
                    TextField("Details, who, why, what it changes", text: $notes, axis: .vertical)
                        .lineLimit(2...5)
                }

                Section {
                    TextField("Place", text: $place)
                    if takesAmount {
                        LabeledContent("Amount €") {
                            TextField("0", value: $amount, format: .number.precision(.fractionLength(0...2)))
                                .keyboardType(.decimalPad)
                                .multilineTextAlignment(.trailing)
                        }
                    }
                }

                Section {
                    PhotosPicker(selection: $picked, matching: .any(of: [.images, .videos]), photoLibrary: .shared()) {
                        Label(loading ? "Adding…" : "Attach photos or videos", systemImage: "camera")
                    }
                    .disabled(loading)
                    if !attachments.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: Space.s2) {
                                ForEach(attachments) { a in
                                    AttachmentThumb(item: a)
                                        .overlay(alignment: .topTrailing) {
                                            Button {
                                                remove(a)
                                            } label: {
                                                Image(systemName: "xmark.circle.fill").symbolRenderingMode(.hierarchical)
                                            }
                                            .buttonStyle(.plain)
                                            .accessibilityLabel("Remove \(a.name)")
                                            .padding(2)
                                        }
                                }
                            }
                        }
                    }
                } footer: {
                    Text("From your photo library. Kept on this iPhone; nothing is uploaded.")
                }

                if let error {
                    Section {
                        Label(error, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color.aeCritical)
                    }
                }
            }
            .navigationTitle("New node")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") { save() }.disabled(loading)
                }
            }
            .onAppear { time = store.clockNow() }
            .onChange(of: picked) { _, items in
                guard !items.isEmpty else { return }
                Task { await load(items) }
            }
        }
    }

    private func save() {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 2 else { return fail("Give the node a title.") }
        let now = store.clockNow()
        guard time <= now else {
            return fail("Log what already happened: \(now.hhmm(in: Schedule.milan)) or earlier. Future steps belong in Plan.")
        }
        let spend = takesAmount && amount > 0
        let note = notes.trimmingCharacters(in: .whitespacesAndNewlines)
        let id = store.addNode(
            NewNode(type: type, title: trimmed, detail: note.isEmpty ? "Added manually from the Now line" : note,
                    place: place.trimmingCharacters(in: .whitespaces).isEmpty ? "Unknown place" : place,
                    coords: "45.6309N 008.7290E", source: "You", at: time,
                    cost: spend ? amount : nil, amount: spend ? amount : nil,
                    category: spend ? (type == .expense ? .food : .unexpected) : nil,
                    manual: true, pending: true, attachments: attachments, links: attachments.isEmpty ? [] : [.photos],
                    incident: type == .incident ? incidentOf(.other, payer: spend ? .traveller : .unknown) : nil),
            origin: .journey)
        Haptics.success()
        onSaved(id)
        dismiss()
    }

    private func fail(_ message: String) {
        Haptics.warning()
        error = message
    }

    private func remove(_ a: JourneyNode.Attachment) {
        attachments.removeAll { $0.id == a.id }
        if let url = URL(string: a.asset) { try? FileManager.default.removeItem(at: url) }
    }

    /// Copies each picked item into the temporary folder. Copy the selection first, then clear it.
    private func load(_ items: [PhotosPickerItem]) async {
        loading = true
        picked = []
        for item in items {
            let isVideo = item.supportedContentTypes.contains { $0.conforms(to: .movie) }
            if isVideo, let movie = try? await item.loadTransferable(type: PickedMovie.self) {
                attachments.append(Self.attachment(.video, at: movie.url))
            } else if let data = try? await item.loadTransferable(type: Data.self),
                      let url = try? Self.write(data, ext: item.supportedContentTypes.first?.preferredFilenameExtension ?? "jpg") {
                attachments.append(Self.attachment(.photo, at: url))
            }
        }
        loading = false
    }

    private static func write(_ data: Data, ext: String) throws -> URL {
        let url = AttachmentFiles.folder.appendingPathComponent("\(UUID().uuidString).\(ext)")
        try data.write(to: url)
        return url
    }

    private static func attachment(_ kind: JourneyNode.Attachment.Kind, at url: URL) -> JourneyNode.Attachment {
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        return .init(id: UUID().uuidString, kind: kind, name: url.lastPathComponent, asset: url.absoluteString, size: size)
    }
}

/// Where picked photos and videos are kept until CloudKit stores them: the app's temporary folder.
enum AttachmentFiles {
    static let folder: URL = {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("attachments", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }()
}

/// A picked video, copied out of the picker's sandbox before it goes away.
struct PickedMovie: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { movie in
            SentTransferredFile(movie.url)
        } importing: { received in
            let copy = AttachmentFiles.folder.appendingPathComponent("\(UUID().uuidString).\(received.file.pathExtension)")
            try FileManager.default.copyItem(at: received.file, to: copy)
            return PickedMovie(url: copy)
        }
    }
}
