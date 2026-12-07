import type { BusinessSummary } from '@/lib/api/summaries'
import { accessKind, filterSummaries, openTableId, previewBars } from './home'

const make = (o: Partial<BusinessSummary>): BusinessSummary => ({
  id: 'b1',
  name: 'Shop',
  currency: 'BDT',
  country: 'BD',
  role: 'OWNER',
  canEdit: true,
  ownerName: null,
  balance: 0,
  tables: [],
  lastOpenedAt: null,
  lastTableId: null,
  createdAt: '2026-10-01T00:00:00Z',
  sharedUntil: null,
  ...o,
})

describe('filterSummaries', () => {
  const list = [
    make({ id: 'a', name: 'Zed', lastOpenedAt: '2026-11-01T10:00:00Z' }),
    make({ id: 'b', name: 'Alpha', lastOpenedAt: '2026-11-05T10:00:00Z' }),
    make({ id: 'c', name: 'Never', createdAt: '2026-10-20T00:00:00Z' }),
    make({ id: 'd', name: 'Shared one', role: 'EDIT' }),
  ]
  it('puts the last opened first, then never-opened ones, newest made first', () => {
    expect(filterSummaries(list, 'all', 'opened').map((b) => b.id)).toEqual(['b', 'a', 'c', 'd'])
  })
  it('A to Z sorts by name', () => {
    expect(filterSummaries(list, 'all', 'name').map((b) => b.name)).toEqual(['Alpha', 'Never', 'Shared one', 'Zed'])
  })
  it('keeps your own or the shared ones', () => {
    expect(filterSummaries(list, 'mine', 'name').map((b) => b.id)).toEqual(['b', 'c', 'a'])
    expect(filterSummaries(list, 'shared', 'name').map((b) => b.id)).toEqual(['d'])
  })
  it('searches the name without caring about capitals', () => {
    expect(filterSummaries(list, 'all', 'name', '  AL ').map((b) => b.id)).toEqual(['b'])
    expect(filterSummaries(list, 'all', 'name', 'zzz')).toEqual([])
  })
})

describe('accessKind', () => {
  it('says how a business is yours or shared', () => {
    expect(accessKind(make({}))).toBe('own')
    expect(accessKind(make({ role: 'EDIT', canEdit: true }))).toBe('edit')
    expect(accessKind(make({ role: 'VIEW', canEdit: false }))).toBe('view')
    expect(accessKind(make({ role: 'TABLE', tables: [{ id: 't', name: 'Costs', color: null, kind: 'TABLE' }] }))).toBe('table')
    expect(accessKind(make({ role: 'TABLE', tables: [{ id: 't', name: 'A', color: null, kind: 'TABLE' }, { id: 'u', name: 'B', color: null, kind: 'TABLE' }] }))).toBe('tables')
  })
})

describe('openTableId', () => {
  const tables = [
    { id: 'cb', name: 'Cash book', color: null, kind: 'LEDGER' as const },
    { id: 't1', name: 'Orders', color: '#0e9f6e', kind: 'TABLE' as const },
  ]
  it('opens the table the person had open, if they may still see it', () => {
    expect(openTableId(make({ tables, lastTableId: 't1' }))).toBe('t1')
    expect(openTableId(make({ tables, lastTableId: 'gone' }))).toBeNull()
    expect(openTableId(make({ tables, lastTableId: 'cb' }))).toBeNull()
  })
  it('a person with one shared table opens it', () => {
    expect(openTableId(make({ role: 'TABLE', tables: [tables[1]] }))).toBe('t1')
  })
})

describe('previewBars', () => {
  it('draws at least four bars, one colour per table, and never more than asked', () => {
    expect(previewBars(make({ tables: [] }))).toHaveLength(4)
    expect(previewBars(make({ tables: [{ id: 'a', name: 'A', color: '#111111', kind: 'TABLE' }] }))[0].color).toBe('#111111')
    expect(previewBars(make({ tables: [] }))[0].color).toBeNull()
    expect(previewBars(make({ tables: Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, name: 'x', color: null, kind: 'TABLE' as const })) }), 5)).toHaveLength(5)
  })
})
