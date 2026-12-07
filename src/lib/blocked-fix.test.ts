import { blockedKind, buildDateFix, pickDateSource } from './blocked-fix'
import type { BlockedRow, EngineRow, EngineTable, RuleConfig } from '@/lib/api/types'

const field = (id: string, type: string, position: number) => ({ id, name: id, type, config: {}, position, locked: false })
const table = (fields: ReturnType<typeof field>[]) => ({ fields }) as unknown as EngineTable
const rule = (dateFieldId: string | null): RuleConfig => ({ amountFieldId: 'amt', dateFieldId, direction: 'IN', conditions: [], category: '', description: '' })
const row = (id: string, values: Record<string, unknown>, version = 1) => ({ id, number: 1, version, values, cells: {} }) as EngineRow
const blocked = (rowId: string, reason: 'date' | 'error' = 'date'): BlockedRow => ({ rowId, number: 1, label: rowId, reason, amount: 10 })

describe('pickDateSource', () => {
  const t = table([field('on', 'DATE', 5), field('odate', 'DATE', 1), field('amt', 'MONEY', 2)])
  it('is the first other date column', () => {
    expect(pickDateSource(t, rule('on'))?.id).toBe('odate')
  })
  it('is nothing when the rule has no date column, or there is no other date column', () => {
    expect(pickDateSource(t, rule(null))).toBeNull()
    expect(pickDateSource(table([field('on', 'DATE', 1)]), rule('on'))).toBeNull()
  })
})

describe('buildDateFix', () => {
  it('copies the source date into the target for every blocked-by-date row', () => {
    const fix = buildDateFix([blocked('a'), blocked('b')], [row('a', { odate: '2026-10-12' }, 3), row('b', { odate: '2026-10-18' })], 'on', 'odate')
    expect(fix.updates).toEqual([
      { id: 'a', values: { on: '2026-10-12' }, version: 3 },
      { id: 'b', values: { on: '2026-10-18' }, version: 1 },
    ])
    expect(fix.missing).toBe(0)
  })
  it('counts rows with no source date (or not loaded) and leaves them alone', () => {
    const fix = buildDateFix([blocked('a'), blocked('b'), blocked('gone')], [row('a', { odate: '2026-10-12' }), row('b', {})], 'on', 'odate')
    expect(fix.updates.map((u) => u.id)).toEqual(['a'])
    expect(fix.missing).toBe(2)
  })
  it('ignores rows blocked by an error, and anything that is not a day', () => {
    expect(buildDateFix([blocked('a', 'error')], [row('a', { odate: '2026-10-12' })], 'on', 'odate')).toEqual({ updates: [], missing: 0 })
    expect(buildDateFix([blocked('a')], [row('a', { odate: '12 Oct' })], 'on', 'odate').missing).toBe(1)
  })
})

describe('blockedKind', () => {
  it('says what kind of problem the rows have', () => {
    expect(blockedKind([])).toBe('none')
    expect(blockedKind([blocked('a')])).toBe('date')
    expect(blockedKind([blocked('a', 'error')])).toBe('error')
    expect(blockedKind([blocked('a'), blocked('b', 'error')])).toBe('both')
  })
})
