import { staleKeys, type ChangesDigest } from './sync'

jest.mock('./api/hooks', () => ({ cashbookQueryOptions: jest.fn() }))
jest.mock('./api/tables', () => ({ rowsQueryOptions: jest.fn() }))

const digest = (over: Partial<ChangesDigest> = {}): ChangesDigest => ({ cursor: 'c', first: false, reset: false, structure: false, cashbook: false, tables: [], sharing: false, lock: false, untracked: [], ...over })
const names = (keys: readonly (readonly unknown[])[]) => keys.map((k) => k.join('/'))

describe('staleKeys', () => {
  it('marks nothing on the first call: there is nothing to compare with yet', () => {
    expect(staleKeys(digest({ first: true }), 'b1')).toEqual([])
  })

  it('marks nothing when nothing changed', () => {
    expect(staleKeys(digest(), 'b1')).toEqual([])
  })

  it('marks everything of the business when the server says to start over', () => {
    const keys = names(staleKeys(digest({ reset: true }), 'b1'))
    expect(keys).toEqual(expect.arrayContaining(['home/b1', 'cashbook/b1', 'tables/b1', 'table-rows/b1', 'invoices/b1', 'categories/b1']))
  })

  it('a Cash book change marks the Cash book, the balances and the reports, and no table', () => {
    const keys = names(staleKeys(digest({ cashbook: true }), 'b1'))
    expect(keys).toEqual(expect.arrayContaining(['home/b1', 'cashbook/b1', 'accounts/b1', 'statement/b1', 'monthly/b1', 'reports/b1', 'combined']))
    expect(keys.some((k) => k.startsWith('table-rows'))).toBe(false)
    expect(keys.some((k) => k.startsWith('tables/'))).toBe(false)
  })

  it('a changed table marks its own rows and totals only', () => {
    const keys = names(staleKeys(digest({ tables: [{ id: 't1', deleted: false }] }), 'b1'))
    expect(keys).toEqual(expect.arrayContaining(['table-rows/b1/t1', 'table-summary/b1/t1']))
    expect(keys.some((k) => k.includes('t2'))).toBe(false)
  })

  it('a new column, table or rule marks the list of tables', () => {
    expect(names(staleKeys(digest({ structure: true }), 'b1'))).toContain('tables/b1')
  })

  it('sharing and the lock date mark what they change', () => {
    expect(names(staleKeys(digest({ sharing: true }), 'b1'))).toContain('access-grants/b1')
    expect(names(staleKeys(digest({ lock: true }), 'b1'))).toEqual(expect.arrayContaining(['businesses', 'home/b1']))
  })
})
