// The pure rules of the business list: which businesses show, in what order, and how a card describes each.
// Same rules as the web's Home (finance-books-web/src/lib/home.ts); the words come from the screen (t).

import type { BusinessSummary } from '@/lib/api/summaries'

export type OwnerFilter = 'all' | 'mine' | 'shared'
export type HomeSort = 'opened' | 'name'

export function filterSummaries(list: BusinessSummary[], owner: OwnerFilter, sort: HomeSort, query = ''): BusinessSummary[] {
  const needle = query.trim().toLowerCase()
  const out = list.filter((b) => {
    if (owner === 'mine' && b.role !== 'OWNER') return false
    if (owner === 'shared' && b.role === 'OWNER') return false
    if (needle && !b.name.toLowerCase().includes(needle)) return false
    return true
  })
  if (sort === 'name') return [...out].sort((a, b) => a.name.localeCompare(b.name))
  // last opened first; never opened ones follow, newest made first
  return [...out].sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? '') || b.createdAt.localeCompare(a.createdAt))
}

/** Who a business belongs to, for the card's line: your own, or shared in one of three ways. */
export function accessKind(b: Pick<BusinessSummary, 'role' | 'canEdit' | 'tables'>): 'own' | 'edit' | 'view' | 'table' | 'tables' {
  if (b.role === 'OWNER') return 'own'
  if (b.role === 'TABLE') return b.tables.length === 1 ? 'table' : 'tables'
  return b.canEdit ? 'edit' : 'view'
}

/** The table a business opens on: the one the person had open (if they may still see it), a shared table, else none (the Cash book). */
export function openTableId(b: Pick<BusinessSummary, 'lastTableId' | 'tables' | 'role'>): string | null {
  const last = b.lastTableId ? b.tables.find((t) => t.id === b.lastTableId) : undefined
  if (last && last.kind === 'TABLE') return last.id
  if (b.role === 'TABLE' && b.tables[0]) return b.tables[0].id
  return null
}

/** Little bars that look like the sheet's rows, one set per table colour (decorative, from the real tables). A null colour means "the theme's accent". */
export function previewBars(b: Pick<BusinessSummary, 'tables'>, max = 5): { width: number; color: string | null }[] {
  const widths = [100, 72, 88, 60, 80, 66]
  const colors: (string | null)[] = b.tables.length > 0 ? b.tables.map((t) => t.color) : [null]
  return Array.from({ length: Math.min(max, Math.max(colors.length * 2, 4)) }, (_, i) => ({ width: widths[i % widths.length], color: colors[i % colors.length] }))
}
