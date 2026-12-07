import type { EngineRow, EngineTable, FieldType, TableField } from './api/types'
import { cellText } from './table-cards'

// What the row form turns into. The same checks the server makes for each column type (the server checks
// again; these rules exist so a person is told what is wrong before anything is sent). Worked-out columns
// (auto number, formula, lookup, rollup) are never typed: the server fills them in.

export const MAX_TEXT = 4000
export const MAX_NUMBER = 1_000_000_000_000
export const DERIVED_TYPES: FieldType[] = ['AUTO', 'LOOKUP', 'ROLLUP', 'FORMULA']

export const isDerived = (field: Pick<TableField, 'type'>) => DERIVED_TYPES.includes(field.type)

/** A draft value: text for typed columns, true/false for a tick, row ids for a link. */
export type DraftValue = string | boolean | string[]
export type RowDraft = Record<string, DraftValue>

/** the columns a person can fill in */
export const editableFields = (table: Pick<EngineTable, 'fields'>): TableField[] => table.fields.filter((f) => !isDerived(f))

export function emptyDraft(table: Pick<EngineTable, 'fields'>): RowDraft {
  const draft: RowDraft = {}
  for (const f of editableFields(table)) draft[f.id] = f.type === 'TICK' ? false : f.type === 'LINK' ? [] : ''
  return draft
}

export function draftFromRow(table: Pick<EngineTable, 'fields'>, row: EngineRow): RowDraft {
  const draft = emptyDraft(table)
  for (const f of editableFields(table)) {
    const raw = row.values[f.id]
    if (f.type === 'TICK') draft[f.id] = raw === true
    else if (f.type === 'LINK') draft[f.id] = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : typeof raw === 'string' && raw ? [raw] : (row.cells[f.id]?.ids ?? [])
    else draft[f.id] = raw === null || raw === undefined ? '' : String(raw)
  }
  return draft
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  if (y < 1900 || y > 2200) return false
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

export type RowErrors = Record<string, string>

function oneValue(field: TableField, draft: DraftValue): { ok: true; value: string | number | boolean | string[] | null } | { ok: false; error: string } {
  if (field.type === 'TICK') return { ok: true, value: draft === true }
  if (field.type === 'LINK') {
    const ids = Array.isArray(draft) ? draft : []
    if (ids.length > 1 && field.config.multiple !== true) return { ok: false, error: 'rows.oneLinkOnly' }
    return { ok: true, value: ids }
  }
  const text = typeof draft === 'string' ? draft : ''
  if (text.trim() === '') return { ok: true, value: null }
  switch (field.type) {
    case 'TEXT':
      return text.length > MAX_TEXT ? { ok: false, error: 'entry.tooLong' } : { ok: true, value: text }
    case 'CHOICE': {
      const options = Array.isArray(field.config.options) ? (field.config.options as string[]) : []
      return options.includes(text) ? { ok: true, value: text } : { ok: false, error: 'rows.notAChoice' }
    }
    case 'NUMBER':
    case 'MONEY': {
      const n = Number(text.replace(/[,\s]/g, ''))
      if (!Number.isFinite(n)) return { ok: false, error: 'rows.notNumber' }
      if (Math.abs(n) > MAX_NUMBER) return { ok: false, error: 'rows.tooLarge' }
      return { ok: true, value: field.type === 'MONEY' ? Math.round((n + Number.EPSILON) * 100) / 100 : Math.round(n * 1e8) / 1e8 }
    }
    case 'DATE':
      return isIsoDate(text.trim()) ? { ok: true, value: text.trim() } : { ok: false, error: 'rows.notDate' }
    default:
      return { ok: false, error: 'rows.notTyped' }
  }
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Checks the draft and gives the values to send. On a change only the columns that changed are sent (so a
 * column someone else changed meanwhile is not overwritten with an old value).
 */
export function buildRowValues(table: Pick<EngineTable, 'fields'>, draft: RowDraft, original?: EngineRow): { ok: true; values: Record<string, unknown>; changed: number } | { ok: false; errors: RowErrors } {
  const errors: RowErrors = {}
  const values: Record<string, unknown> = {}
  for (const field of editableFields(table)) {
    const result = oneValue(field, draft[field.id] ?? (field.type === 'TICK' ? false : field.type === 'LINK' ? [] : ''))
    if (!result.ok) {
      errors[field.id] = result.error
      continue
    }
    if (original) {
      const before = oneValue(field, draftFromRow({ fields: [field] }, original)[field.id])
      if (before.ok && sameValue(before.value, result.value)) continue
      values[field.id] = result.value
    } else if (result.value !== null && !(Array.isArray(result.value) && result.value.length === 0) && !(field.type === 'TICK' && result.value === false)) {
      values[field.id] = result.value
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, values, changed: Object.keys(values).length }
}

/** What a linked row is called in a picker: its first text column, else its number. */
export function rowLabel(table: Pick<EngineTable, 'fields'>, row: EngineRow, currency: string): string {
  const title = table.fields.find((f) => f.type === 'TEXT') ?? table.fields[0]
  const text = title ? cellText(title, row, currency) : ''
  return text || `#${row.number}`
}
