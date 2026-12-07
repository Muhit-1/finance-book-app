// Tools for several rows of a table: pick some, set one column for all of them, copy a row. Pure, so every rule is a
// test. Same ideas as the web's row menu and bulk edit (finance-books-web).

import type { EngineRow, TableField } from '@/lib/api/types'

const DERIVED = ['AUTO', 'LOOKUP', 'ROLLUP', 'FORMULA']

/** Adds the id to the picked ones, or takes it out when it was already picked. */
export function toggleId(picked: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(picked)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

/** The columns that can be set for many rows at once: a choice (one of its choices) or a tick box (yes / no). */
export function bulkSetFields(fields: TableField[]): TableField[] {
  return fields.filter((f) => (f.type === 'CHOICE' && Array.isArray(f.config.options) && f.config.options.length > 0) || f.type === 'TICK')
}

/** What a column can be set to: its choices, or true / false for a tick box. */
export function bulkSetOptions(field: TableField): { value: string | boolean; label: string }[] {
  if (field.type === 'TICK') return [{ value: true, label: 'Yes' }, { value: false, label: 'No' }]
  return ((field.config.options as string[] | undefined) ?? []).map((o) => ({ value: o, label: o }))
}

/** The updates that set `fieldId` to `value` in every picked row (with each row's version, so a change meanwhile is not overwritten). */
export function buildBulkSet(picked: ReadonlySet<string>, rows: EngineRow[], fieldId: string, value: unknown) {
  return rows.filter((r) => picked.has(r.id)).map((r) => ({ id: r.id, values: { [fieldId]: value }, version: r.version }))
}

/** The values of a row that a copy starts with: every column a person types in (not the worked-out ones), as they are. */
export function copyValues(fields: TableField[], row: EngineRow): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    if (DERIVED.includes(f.type)) continue
    const v = row.values[f.id]
    if (v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)) out[f.id] = v
  }
  return out
}
