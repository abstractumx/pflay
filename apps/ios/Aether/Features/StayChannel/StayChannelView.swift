import SwiftUI

// Guest ↔ property channel. Spec: product doc §5.11.
struct StayChannelView: View {
    @State private var messages = SampleData.messages
    @State private var requests = SampleData.requests
    @State private var draft = ""
    @State private var shareArrival = true
    @FocusState private var composing: Bool

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: Space.s4) {
                    header
                    people
                    pinned
                    delayCard
                    requestsSection
                    SectionLabel(text: "Conversation")
                    ForEach(messages) { message in
                        MessageBubble(message: message).id(message.id)
                    }
                }
                .padding(.horizontal, Space.screen)
                .padding(.bottom, Space.s4)
            }
            .onChange(of: messages) {
                withAnimation(Motion.smooth) { proxy.scrollTo(messages.last?.id, anchor: .bottom) }
            }
        }
        .background(Color.aeBase.ignoresSafeArea())
        .safeAreaInset(edge: .bottom) { composer }
        .navigationTitle("Stay channel")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var header: some View {
        HStack(spacing: Space.s3) {
            RoundedRectangle(cornerRadius: Radius.control, style: .continuous)
                .fill(LinearGradient(colors: [.indigo, .aeAccent], startPoint: .topLeading, endPoint: .bottomTrailing))
                .frame(width: 56, height: 56)
                .overlay(Image(systemName: "building.2.fill").foregroundStyle(.white))
            VStack(alignment: .leading, spacing: 2) {
                Text("The Greenwich").font(.aeTitle2)
                Text("Ref GRW-48213 · 2 nights · King room").font(.aeFootnote).foregroundStyle(.secondary)
            }
            Spacer()
            StatusPill(status: .onTime, text: "Confirmed")
        }
        .padding(.top, Space.s3)
    }

    private var people: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Space.s3) {
                ForEach(SampleData.staff, id: \.0) { person in
                    HStack(spacing: Space.s2) {
                        Text(person.0.split(separator: " ").compactMap(\.first).map(String.init).joined())
                            .font(.aeCaption)
                            .frame(width: 32, height: 32)
                            .background(Color.aeInset, in: Circle())
                        VStack(alignment: .leading, spacing: 0) {
                            Text(person.0).font(.aeFootnote.weight(.semibold))
                            Text(person.1).font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                    .padding(.horizontal, Space.s3)
                    .padding(.vertical, Space.s2)
                    .background(.ultraThinMaterial, in: Capsule())
                }
            }
        }
        .overlay(alignment: .bottomLeading) {
            Text("Usually replies in 15 min · local time 08:12")
                .font(.caption2).foregroundStyle(.tertiary)
                .offset(y: 18)
        }
        .padding(.bottom, Space.s3)
    }

    private var pinned: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            SectionLabel(text: "Pinned")
            ForEach(SampleData.pinned, id: \.0) { item in
                Label(item.1, systemImage: item.0).font(.aeCallout)
            }
        }
        .glassCard()
    }

    private var delayCard: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            Label("From your Command Center", systemImage: "dot.radiowaves.left.and.right")
                .font(.aeCaption).foregroundStyle(Color.aeLive)
            Text("Arrival now ≈ 18:40. Tell the front desk?").font(.aeHeadline)
            Toggle("Share live arrival time", isOn: $shareArrival).font(.aeFootnote)
            Button("Send update") {
                send("Quick heads-up: my flight lands at JFK 17:20, so I'll arrive around 18:40.")
            }
            .buttonStyle(.borderedProminent)
            .tint(.aeAccent)
        }
        .glassCard(live: true)
    }

    private var requestsSection: some View {
        VStack(spacing: Space.s2) {
            SectionLabel(text: "Requests")
            ForEach(requests) { request in
                HStack {
                    Image(systemName: request.symbol).frame(width: 24).foregroundStyle(Color.aeAccent)
                    VStack(alignment: .leading) {
                        Text(request.title).font(.aeCallout)
                        if let price = request.price {
                            Text(price, format: .currency(code: "EUR")).font(.aeFootnote).foregroundStyle(.secondary)
                        }
                    }
                    Spacer()
                    StatusPill(status: status(for: request.state), text: request.state.rawValue)
                }
                .glassCard()
            }
        }
    }

    private func status(for state: StayRequest.State) -> Status {
        switch state {
        case .requested: .watch
        case .accepted, .done: .onTime
        case .declined: .critical
        }
    }

    private var composer: some View {
        HStack(spacing: Space.s2) {
            Menu {
                Button("Early check-in", systemImage: "sunrise") { addRequest("Early check-in", "sunrise") }
                Button("Late checkout", systemImage: "moon") { addRequest("Late checkout", "moon") }
                Button("Report an issue", systemImage: "exclamationmark.triangle") { addRequest("Issue: no hot water", "exclamationmark.triangle") }
            } label: {
                Image(systemName: "plus.circle.fill").font(.title2).foregroundStyle(Color.aeAccent)
            }
            .accessibilityLabel("New request")
            TextField("Message the property", text: $draft, axis: .vertical)
                .focused($composing)
                .padding(.horizontal, Space.s3)
                .padding(.vertical, Space.s2)
                .background(Color.aeInset, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            Button {
                send(draft)
            } label: {
                Image(systemName: "arrow.up.circle.fill").font(.title)
            }
            .disabled(draft.trimmingCharacters(in: .whitespaces).isEmpty)
            .accessibilityLabel("Send")
        }
        .padding(.horizontal, Space.screen)
        .padding(.vertical, Space.s2)
        .background(.bar)
    }

    private func addRequest(_ title: String, _ symbol: String) {
        Haptics.light()
        withAnimation(Motion.smooth) { requests.insert(StayRequest(title: title, symbol: symbol, price: nil, state: .requested), at: 0) }
    }

    private func send(_ text: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        Haptics.light()
        withAnimation(Motion.smooth) { messages.append(Message(author: .guest, text: trimmed, time: Date())) }
        draft = ""
        Task {
            try? await Task.sleep(for: .seconds(2))
            Haptics.success()
            withAnimation(Motion.smooth) {
                messages.append(Message(author: .staff(name: "Marcus Hill", role: "Front desk"),
                                        text: "Got it, thank you! We'll have everything ready for you.", time: Date()))
            }
        }
    }
}

struct MessageBubble: View {
    let message: Message

    private var isGuest: Bool { message.author == .guest }

    var body: some View {
        VStack(alignment: isGuest ? .trailing : .leading, spacing: Space.s1) {
            if case let .staff(name, role) = message.author {
                Text("\(name) · \(role)").font(.caption2).foregroundStyle(.secondary)
            }
            Text(message.text)
                .font(.aeBody)
                .padding(.horizontal, Space.s3)
                .padding(.vertical, Space.s2)
                .foregroundStyle(isGuest ? .white : .primary)
                .background(isGuest ? Color.aeAccent : Color.aeInset,
                            in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            Text(message.time, format: .dateTime.hour().minute())
                .font(.caption2).foregroundStyle(.tertiary)
        }
        .frame(maxWidth: .infinity, alignment: isGuest ? .trailing : .leading)
        .padding(isGuest ? .leading : .trailing, Space.s7)
        .transition(.move(edge: .bottom).combined(with: .opacity))
        .accessibilityElement(children: .combine)
    }
}
