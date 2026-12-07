// What the search screen lists: the server's answer turned into groups of lines, plus the actions that match the
// words. Pure, so every rule is a test. The words (group names, action names) come from the screen (t).

import type { SearchResult } from '@/lib/api/search'

export type SearchGroup = 'tables' | 'rows' | 'cashbook' | 'invoices' | 'actions'
export const SEARCH_GROUPS: SearchGroup[] = ['tables', 'rows', 'cashbook', 'invoices', 'actions']

export type SearchTarget =
  | { kind: 'table'; id: string }
  | { kind: 'cashbook' }
  | { kind: 'row'; tableId: string; rowId: string }
  | { kind: 'entry'; id: string }
  | { kind: 'invoice'; id: string }
  | { kind: 'action'; action: ActionKey }

export type ActionKey = 'invoices' | 'connections' | 'statement' | 'monthly' | 'newTable' | 'uploadSheet' | 'share' | 'lockPeriod' | 'settings'

export interface SearchHit {
  key: string
  group: SearchGroup
  // plain text for most lines; for an action the screen looks the label up by `action`
  label: string
  sub?: string
  tag?: string
  color?: string | null
  amount?: { value: number; direction: 'IN' | 'OUT' }
  target: SearchTarget
}

const ACTIONS: { key: ActionKey; owner: boolean }[] = [
  { key: 'invoices', owner: false },
  { key: 'connections', owner: false },
  { key: 'statement', owner: false },
  { key: 'monthly', owner: false },
  { key: 'newTable', owner: true },
  { key: 'uploadSheet', owner: true },
  { key: 'share', owner: true },
  { key: 'lockPeriod', owner: true },
  { key: 'settings', owner: true },
]

/** The actions whose name (`names[key]`) contains the words; an empty search lists them all. Owner-only ones only for the owner. */
export function matchingActions(words: string, names: Record<ActionKey, string>, canManage: boolean): ActionKey[] {
  const needle = words.trim().toLowerCase()
  return ACTIONS.filter((a) => (canManage || !a.owner) && (needle === '' || names[a.key].toLowerCase().includes(needle))).map((a) => a.key)
}

export function buildHits(found: SearchResult | undefined, words: string, names: Record<ActionKey, string>, canManage: boolean): SearchHit[] {
  const out: SearchHit[] = []
  if (found) {
    for (const t of found.tables) out.push({ key: `t-${t.id}`, group: 'tables', label: t.name, color: t.color, target: t.kind === 'LEDGER' ? { kind: 'cashbook' } : { kind: 'table', id: t.id } })
    for (const r of found.rows) out.push({ key: `r-${r.rowId}`, group: 'rows', label: r.title, sub: `${r.field}: ${r.value}`, tag: r.tableName, color: r.tableColor, target: { kind: 'row', tableId: r.tableId, rowId: r.rowId } })
    for (const e of found.entries) out.push({ key: `e-${e.id}`, group: 'cashbook', label: e.memo || e.counterparty || '', sub: e.date.slice(0, 10), amount: { value: e.amount, direction: e.direction }, target: { kind: 'entry', id: e.id } })
    for (const i of found.invoices) out.push({ key: `i-${i.id}`, group: 'invoices', label: `#${i.number} · ${i.client}`, sub: i.status.toLowerCase(), amount: { value: i.total, direction: 'IN' }, target: { kind: 'invoice', id: i.id } })
  }
  for (const key of matchingActions(words, names, canManage)) out.push({ key: `a-${key}`, group: 'actions', label: names[key], target: { kind: 'action', action: key } })
  return out
}

/** The hits in the order of the groups (tables first, actions last). */
export function groupHits(hits: SearchHit[]): { group: SearchGroup; hits: SearchHit[] }[] {
  return SEARCH_GROUPS.map((group) => ({ group, hits: hits.filter((h) => h.group === group) })).filter((g) => g.hits.length > 0)
}
