// What to do about rows that match a "Posts to Cash book" rule but cannot post. Pure, so every rule is a test.
// Same rules as the web (finance-books-web/src/lib/blocked-fix.ts): keep them in step.
//
// The common case is a date: the rule posts on "Delivered on" and some delivered rows have none. When the table has
// another date column (the order date), the rows can be given that date in one go. Nothing else is guessed.

import type { BlockedRow, EngineRow, EngineTable, RuleConfig, TableField } from '@/lib/api/types'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** The date column to copy from: the first other date column of the table (null when there is none or the rule has no date). */
export function pickDateSource(table: Pick<EngineTable, 'fields'>, rule: RuleConfig): TableField | null {
  if (!rule.dateFieldId) return null
  return [...table.fields].filter((f) => f.type === 'DATE' && f.id !== rule.dateFieldId).sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0] ?? null
}

/** The row updates that give each blocked-by-date row the date of `sourceFieldId`; `missing` rows have no such date either. */
export function buildDateFix(blocked: BlockedRow[], rows: EngineRow[], targetFieldId: string, sourceFieldId: string) {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const updates: { id: string; values: Record<string, unknown>; version: number }[] = []
  let missing = 0
  for (const b of blocked) {
    if (b.reason !== 'date') continue
    const row = byId.get(b.rowId)
    const v = row?.values[sourceFieldId]
    if (row && typeof v === 'string' && ISO_DAY.test(v)) updates.push({ id: row.id, values: { [targetFieldId]: v }, version: row.version })
    else missing++
  }
  return { updates, missing }
}

/** Why the rows cannot post: 'date', 'error' or 'both'. */
export function blockedKind(blocked: BlockedRow[]): 'date' | 'error' | 'both' | 'none' {
  if (blocked.length === 0) return 'none'
  const dates = blocked.filter((b) => b.reason === 'date').length
  if (dates === blocked.length) return 'date'
  if (dates === 0) return 'error'
  return 'both'
}
