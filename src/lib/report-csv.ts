import type { ReportTransaction } from './api/reports'
import { toCsv } from './files'

/** the report's entries as CSV: one line per entry, money in positive and money out negative */
export function reportCsv(transactions: ReportTransaction[], labels: { date: string; type: string; entry: string; category: string; who: string; amount: string; income: string; expense: string }): string {
  const rows: (string | number)[][] = [[labels.date, labels.type, labels.entry, labels.category, labels.who, labels.amount]]
  for (const tx of transactions) {
    rows.push([tx.date.slice(0, 10), tx.type === 'INCOME' ? labels.income : labels.expense, tx.memo ?? '', tx.categoryName ?? '', tx.counterparty ?? '', tx.type === 'INCOME' ? tx.amount : -tx.amount])
  }
  // the text columns are protected from being read as formulas
  return toCsv(rows, [1, 2, 3, 4])
}
