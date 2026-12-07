import type { EngineRow, EngineTable, TableField } from './api/types'
import { formatDay, formatMoney } from './format'

const MAX_LINES = 4

/** A value in words: money with its currency, a day as a day, a tick as a check mark. */
export function valueText(field: Pick<TableField, 'type'>, raw: unknown, currency: string): string {
  if (raw === null || raw === undefined || raw === '') return ''
  if (field.type === 'TICK') return raw ? '✓' : ''
  if (Array.isArray(raw)) return raw.join(', ')
  if (typeof raw === 'number') return field.type === 'MONEY' ? formatMoney(raw, currency) : String(raw)
  if (typeof raw === 'boolean') return raw ? '✓' : ''
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) return formatDay(raw)
  return String(raw)
}

/** What a cell shows, in words: the server's worked-out value for derived columns, the stored one otherwise. */
export function cellText(field: TableField, row: EngineRow, currency: string): string {
  const worked = row.cells[field.id]
  return valueText(field, worked ? (worked.e ? worked.e : worked.v) : row.values[field.id], currency)
}

/** A phone shows a table row as a card: the first text column is the title, the next filled columns are its lines. */
export function cardLines(table: Pick<EngineTable, 'fields'>, row: EngineRow, currency: string) {
  const title = table.fields.find((f) => f.type === 'TEXT') ?? table.fields[0]
  const titleText = title ? cellText(title, row, currency) : ''
  const lines = table.fields
    .filter((f) => f !== title)
    .map((f) => ({ id: f.id, name: f.name, text: cellText(f, row, currency) }))
    .filter((l) => l.text !== '')
    .slice(0, MAX_LINES)
  return { title: titleText || `#${row.number}`, lines }
}
