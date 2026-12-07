import { QueryClient } from '@tanstack/react-query'
import { downloadCopy, findCachedEntry, MAX_ROW_PAGES, offlineEntriesKey, settledInBatches } from './copy'

const mockGet = jest.fn()
jest.mock('../api/client', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
  ApiError: class extends Error {},
}))

const field = { id: 'f1', name: 'Name', type: 'TEXT', config: {} }
const tables = [
  { id: 't1', name: 'Orders', kind: 'TABLE', fields: [field], rowCount: 120 },
  { id: 't2', name: 'Costs', kind: 'TABLE', fields: [field], rowCount: 3 },
  { id: 'L', name: 'Cash book', kind: 'LEDGER', fields: [], rowCount: 0 },
]

function fakeServer(opts: { orders?: number; entries?: number } = {}) {
  const orders = opts.orders ?? 120
  const entries = opts.entries ?? 230
  mockGet.mockImplementation(async (path: string) => {
    if (path.endsWith('/tables')) return tables
    const rows = path.match(/\/tables\/(\w+)\/rows\?limit=(\d+)&offset=(\d+)/)
    if (rows) {
      const total = rows[1] === 't1' ? orders : 3
      const offset = Number(rows[3])
      const count = Math.max(0, Math.min(Number(rows[2]), total - offset))
      return {
        total,
        offset,
        rows: Array.from({ length: count }, (_, i) => ({
          id: `${rows[1]}-${offset + i}`,
          number: offset + i + 1,
          version: 1,
          values: {},
          cells: {},
        })),
      }
    }
    if (path.includes('/transactions/page')) {
      const limit = Number(path.match(/limit=(\d+)/)?.[1])
      const from = Number(path.match(/cursor=(\d+)/)?.[1] ?? 0)
      const items = Array.from({ length: Math.max(0, Math.min(limit, entries - from)) }, (_, i) => ({
        id: `e${from + i}`,
        accountId: 'a',
        date: '2026-10-01',
        memo: null,
        counterparty: null,
        amount: 1,
        type: 'INCOME',
        category: null,
      }))
      return { items, total: entries, nextCursor: from + limit < entries ? String(from + limit) : null }
    }
    return []
  })
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })

beforeEach(() => mockGet.mockReset())

describe('downloadCopy', () => {
  it('keeps every row of every table and every entry, and says how many', async () => {
    fakeServer()
    const client = newClient()
    const report = await downloadCopy(client, 'b1', { canSeeBooks: true, full: true })
    expect(report).toMatchObject({ tables: 2, rows: 123, entries: 230, capped: false })
    // 120 rows in pages of 50 = 3 requests; 230 entries in pages of 100 = 3 requests
    const rowCalls = mockGet.mock.calls.filter(([p]) => /\/t1\/rows/.test(p)).length
    expect(rowCalls).toBe(3)
    expect(client.getQueryData(offlineEntriesKey('b1'))).toBeDefined()
  })

  it('without the full copy only the first page of each is kept', async () => {
    fakeServer()
    const client = newClient()
    const report = await downloadCopy(client, 'b1', { canSeeBooks: true, full: false })
    expect(report.rows).toBe(0)
    expect(report.entries).toBe(0)
    expect(mockGet.mock.calls.filter(([p]) => /\/t1\/rows/.test(p)).length).toBe(1)
    expect(client.getQueryData(offlineEntriesKey('b1'))).toBeUndefined()
  })

  it('a guest who cannot see the Cash book never asks for it', async () => {
    fakeServer()
    await downloadCopy(newClient(), 'b1', { canSeeBooks: false, full: true })
    expect(mockGet.mock.calls.some(([p]) => String(p).includes('/transactions/page'))).toBe(false)
    expect(mockGet.mock.calls.some(([p]) => String(p).includes('/home'))).toBe(false)
  })

  it('says so when a table is larger than the limit', async () => {
    fakeServer({ orders: (MAX_ROW_PAGES + 2) * 50 })
    const report = await downloadCopy(newClient(), 'b1', { canSeeBooks: false, full: true })
    expect(report.capped).toBe(true)
    expect(report.rows).toBe(MAX_ROW_PAGES * 50 + 3)
  })

  it('a failing request is skipped and does not stop the rest', async () => {
    fakeServer()
    const ok = mockGet.getMockImplementation()!
    mockGet.mockImplementation(async (path: string) => {
      if (/\/t1\/rows/.test(path)) throw new Error('network')
      return ok(path)
    })
    const report = await downloadCopy(newClient(), 'b1', { canSeeBooks: true, full: true })
    expect(report.rows).toBe(3)
    expect(report.entries).toBe(230)
  })

  it('does not download again what is fresh', async () => {
    fakeServer()
    const client = newClient()
    await downloadCopy(client, 'b1', { canSeeBooks: true, full: true })
    const calls = mockGet.mock.calls.length
    await downloadCopy(client, 'b1', { canSeeBooks: true, full: true })
    expect(mockGet.mock.calls.length).toBe(calls)
  })
})

describe('settledInBatches', () => {
  it('never runs more than the batch size together, and keeps going after a failure', async () => {
    let running = 0
    let peak = 0
    const task =
      (fail = false) =>
      async () => {
        running++
        peak = Math.max(peak, running)
        await new Promise((r) => setTimeout(r, 5))
        running--
        if (fail) throw new Error('x')
        return 1
      }
    const result = await settledInBatches([task(), task(true), task(), task(), task(), task()], 3)
    expect(peak).toBe(3)
    expect(result.map((r) => r.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
      'fulfilled',
      'fulfilled',
      'fulfilled',
    ])
  })
})

describe('findCachedEntry', () => {
  it('finds an entry in the full copy, then in a Cash book page', async () => {
    fakeServer()
    const client = newClient()
    await downloadCopy(client, 'b1', { canSeeBooks: true, full: true })
    expect(findCachedEntry(client, 'b1', 'e150')?.id).toBe('e150')
    expect(findCachedEntry(client, 'b1', 'nope')).toBeUndefined()
    expect(findCachedEntry(client, undefined, 'e1')).toBeUndefined()
    client.setQueryData(['cashbook', 'b2', { q: 'x' }], {
      pages: [{ items: [{ id: 'z1' }], total: 1, nextCursor: null }],
      pageParams: [''],
    })
    expect(findCachedEntry(client, 'b2', 'z1')?.id).toBe('z1')
  })
})
