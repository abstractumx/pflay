import SwiftUI

// Cost dashboard. Spec: product doc §5.6.
struct CostDashboardView: View {
    @State private var expenses = SampleData.expenses

    private var actual: Double { expenses.reduce(0) { $0 + $1.amount } }

    private func total(_ category: Expense.Category) -> Double {
        expenses.filter { $0.category == category }.reduce(0) { $0 + $1.amount }
    }

    var body: some View {
        List {
            Section {
                CostMeter(estimate: SampleData.estimate, actual: actual,
                          segments: Expense.Category.allCases.map { ($0.rawValue, total($0), $0.color) })
                    .padding(.vertical, Space.s2)
            }
            Section("By category") {
                ForEach(Expense.Category.allCases, id: \.self) { category in
                    HStack {
                        Label(category.rawValue, systemImage: category.symbol)
                            .foregroundStyle(category.color)
                        Spacer()
                        Text(total(category), format: .currency(code: "EUR"))
                            .font(.aeNumericM)
                    }
                }
            }
            Section("Expenses") {
                ForEach(expenses.sorted { $0.time > $1.time }) { expense in
                    HStack {
                        Image(systemName: expense.category.symbol)
                            .foregroundStyle(expense.category.color)
                            .frame(width: 24)
                        VStack(alignment: .leading) {
                            Text(expense.title)
                            Text(expense.time, format: .dateTime.day().month().hour().minute())
                                .font(.aeFootnote).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text(expense.amount, format: .currency(code: "EUR")).font(.aeNumericM)
                    }
                }
            }
        }
        .navigationTitle("Cost")
        .toolbar {
            Button {
                Haptics.light()
                withAnimation(Motion.smooth) {
                    expenses.append(Expense(category: .food, title: "Scanned receipt · Café", amount: 14.5, time: Date()))
                }
            } label: {
                Label("Scan receipt", systemImage: "doc.viewfinder")
            }
        }
    }
}
