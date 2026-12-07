import type { SearchResult } from '@/lib/api/search'
import { buildHits, groupHits, matchingActions, type ActionKey } from './search'

const names: Record<ActionKey, string> = {
  invoices: 'Invoices',
  connections: 'Connections',
  statement: 'Fund statement',
  monthly: 'Monthly view',
  newTable: 'New table',
  uploadSheet: 'Upload a sheet',
  share: 'Share this business',
  lockPeriod: 'Lock a period',
  settings: 'Settings',
}

const found: SearchResult = {
  q: 'nila',
  tables: [
    { id: 'cb', name: 'Cash book', color: null, kind: 'LEDGER' },
    { id: 't1', name: 'Orders', color: '#0e9f6e', kind: 'TABLE' },
  ],
  rows: [{ tableId: 't1', tableName: 'Orders', tableColor: '#0e9f6e', rowId: 'r1', number: 1, title: 'Nila Berg', field: 'Customer', value: 'Nila Berg' }],
  entries: [{ id: 'e1', accountId: 'a1', date: '2026-10-03T00:00:00.000Z', memo: 'Order ORD-0001', counterparty: null, amount: 1860, direction: 'IN' }],
  invoices: [{ id: 'i1', number: '1001', client: 'Nila Traders', total: 4250, status: 'DRAFT' }],
}

describe('matchingActions', () => {
  it('lists every action for the owner when nothing is typed', () => {
    expect(matchingActions('', names, true)).toHaveLength(9)
  })
  it('lists only the actions anyone may use for a guest', () => {
    expect(matchingActions('', names, false)).toEqual(['invoices', 'connections', 'statement', 'monthly'])
  })
  it('matches the words in the name, any capitals', () => {
    expect(matchingActions(' LOCK ', names, true)).toEqual(['lockPeriod'])
    expect(matchingActions('lock', names, false)).toEqual([])
  })
})

describe('buildHits', () => {
  it('turns the answer into lines that say where they open', () => {
    const hits = buildHits(found, 'nila', names, true)
    expect(hits.find((h) => h.key === 't-cb')?.target).toEqual({ kind: 'cashbook' })
    expect(hits.find((h) => h.key === 't-t1')?.target).toEqual({ kind: 'table', id: 't1' })
    expect(hits.find((h) => h.key === 'r-r1')).toMatchObject({ label: 'Nila Berg', sub: 'Customer: Nila Berg', tag: 'Orders', target: { kind: 'row', tableId: 't1', rowId: 'r1' } })
    expect(hits.find((h) => h.key === 'e-e1')).toMatchObject({ label: 'Order ORD-0001', sub: '2026-10-03', amount: { value: 1860, direction: 'IN' } })
    expect(hits.find((h) => h.key === 'i-i1')).toMatchObject({ label: '#1001 · Nila Traders', sub: 'draft' })
  })
  it('with no answer yet it still offers the matching actions', () => {
    expect(buildHits(undefined, 'sett', names, true).map((h) => h.key)).toEqual(['a-settings'])
  })
})

describe('groupHits', () => {
  it('orders the groups tables, rows, Cash book, invoices, actions and leaves out empty ones', () => {
    const groups = groupHits(buildHits({ ...found, rows: [] }, 'nila', names, false))
    expect(groups.map((g) => g.group)).toEqual(['tables', 'cashbook', 'invoices'])
  })
})
