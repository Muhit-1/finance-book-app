import type { EngineRow, Transaction } from '../api/types'
import { entryMatches, filterEntries, rowMatches, searchRows } from './local-query'

const entry = (over: Partial<Transaction>): Transaction => ({
  id: 'x',
  accountId: 'a1',
  date: '2026-10-05T00:00:00.000Z',
  memo: null,
  counterparty: null,
  amount: 1250.5,
  type: 'EXPENSE',
  category: null,
  ...over,
})

describe('entryMatches', () => {
  const e = entry({ memo: 'Packaging boxes', counterparty: 'Rahim Traders', category: { id: 'c', name: 'Supplies' } })
  it('finds words in the memo, name, category and amount', () => {
    expect(entryMatches(e, 'boxes')).toBe(true)
    expect(entryMatches(e, 'rahim')).toBe(true)
    expect(entryMatches(e, 'supplies')).toBe(true)
    expect(entryMatches(e, '1250.5')).toBe(true)
  })
  it('needs every word', () => {
    expect(entryMatches(e, 'boxes rahim')).toBe(true)
    expect(entryMatches(e, 'boxes karim')).toBe(false)
  })
  it('an empty search matches all', () => {
    expect(entryMatches(e, '   ')).toBe(true)
  })
  it('finds the date as typed in ISO form', () => {
    expect(entryMatches(e, '2026-10-05')).toBe(true)
  })
})

describe('filterEntries', () => {
  const list = [
    entry({ id: '1', type: 'INCOME', memo: 'Sale' }),
    entry({ id: '2', type: 'EXPENSE', memo: 'Rent' }),
    entry({ id: '3', type: 'EXPENSE', accountId: 'a2', memo: 'Rent b' }),
  ]
  it('narrows by type, cash book and words together', () => {
    expect(filterEntries(list, { type: 'EXPENSE' }).map((x) => x.id)).toEqual(['2', '3'])
    expect(filterEntries(list, { accountId: 'a2' }).map((x) => x.id)).toEqual(['3'])
    expect(filterEntries(list, { type: 'EXPENSE', q: 'rent', accountId: 'a1' }).map((x) => x.id)).toEqual(['2'])
    expect(filterEntries(list, {}).length).toBe(3)
  })
})

describe('rows', () => {
  const table = {
    fields: [
      { id: 'n', name: 'Name', type: 'TEXT' as const, config: {} },
      { id: 'p', name: 'Price', type: 'MONEY' as const, config: {} },
    ],
  }
  const row = (number: number, name: string, price: number): EngineRow => ({
    id: `r${number}`,
    number,
    version: 1,
    values: { n: name, p: price },
    cells: {},
  })
  const rows = [row(1, 'Blue shirt', 500), row(2, 'Red scarf', 250)]
  it('finds a row by any shown cell or its number', () => {
    expect(rowMatches(table as never, rows[0], 'blue', 'BDT')).toBe(true)
    expect(rowMatches(table as never, rows[0], 'scarf', 'BDT')).toBe(false)
    expect(searchRows(table as never, rows, '2', 'BDT').map((r) => r.id)).toEqual(['r2'])
    expect(searchRows(table as never, rows, '', 'BDT').length).toBe(2)
  })
})
