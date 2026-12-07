import type { CategoryType, EngineRow, EngineTable, Transaction } from '../api/types'
import { formatAmount, formatDay } from '../format'
import { cellText } from '../table-cards'

// With no connection the phone answers a search from its full copy. Same idea as the server's search (words in the
// memo, name, category, date or amount), but only on what the phone holds.

export interface EntryFilter {
  q?: string
  type?: CategoryType
  accountId?: string
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

/** An entry matches when every word typed is found somewhere in it. */
export function entryMatches(entry: Transaction, q: string): boolean {
  const needles = words(q)
  if (needles.length === 0) return true
  const hay = [
    entry.memo,
    entry.counterparty,
    entry.category?.name,
    entry.source?.tableName,
    entry.date.slice(0, 10),
    formatDay(entry.date),
    formatAmount(entry.amount),
    String(entry.amount),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return needles.every((word) => hay.includes(word))
}

export function filterEntries(entries: Transaction[], filter: EntryFilter): Transaction[] {
  return entries.filter(
    (e) =>
      (!filter.type || e.type === filter.type) &&
      (!filter.accountId || e.accountId === filter.accountId) &&
      entryMatches(e, filter.q ?? ''),
  )
}

/** A row matches when every word typed is found in one of its shown cells. */
export function rowMatches(table: Pick<EngineTable, 'fields'>, row: EngineRow, q: string, currency: string): boolean {
  const needles = words(q)
  if (needles.length === 0) return true
  const hay = `${row.number} ${table.fields.map((f) => cellText(f, row, currency)).join(' ')}`.toLowerCase()
  return needles.every((word) => hay.includes(word))
}

export function searchRows(
  table: Pick<EngineTable, 'fields'>,
  rows: EngineRow[],
  q: string,
  currency: string,
): EngineRow[] {
  return rows.filter((row) => rowMatches(table, row, q, currency))
}
