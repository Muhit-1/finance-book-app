import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query'
import type { InfiniteData } from '@tanstack/react-query'
import type { EngineRows, TransactionPage } from '@/lib/api/types'

// A check against a REAL running API (not part of the normal test run):
//   LIVE_API=http://localhost:3000 npx jest src/__tests__/live
// The API must allow password sign-in (AUTH_PASSWORD_ENABLED=true, local development only). It makes a throw-away
// user with a business, 230 entries and a 120-row table, downloads the full offline copy the way the app does,
// follows a change through the "what changed" feed, then deletes the user again.

const LIVE = process.env.LIVE_API
const suite = LIVE ? describe : describe.skip

jest.setTimeout(120_000)
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(), AFTER_FIRST_UNLOCK: 0 }))

// Jest runs with React Native's own fetch, which needs a phone. A small stand-in over Node's http module does the same
// job for the app's code (status, ETag header, text, JSON) against the live API.
function nodeFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; signal?: { aborted?: boolean } } = {}) {
  const http = jest.requireActual('http') as typeof import('http')
  return new Promise<Response>((resolve, reject) => {
    const headers = { ...init.headers, ...(init.body ? { 'Content-Length': String(Buffer.byteLength(init.body)) } : {}) }
    const req = http.request(url, { method: init.method ?? 'GET', headers }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (c: Buffer) => chunks.push(c))
      res.on('end', () => {
        const body = Buffer.concat(chunks)
        const status = res.statusCode ?? 0
        resolve({
          ok: status >= 200 && status < 300,
          status,
          headers: { get: (name: string) => (res.headers[name.toLowerCase()] as string | undefined) ?? null },
          text: async () => body.toString('utf8'),
          json: async () => JSON.parse(body.toString('utf8')),
          arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
        } as unknown as Response)
      })
    })
    req.on('error', reject)
    if (init.body) req.write(init.body)
    req.end()
  })
}
global.fetch = nodeFetch as unknown as typeof fetch

suite('the offline copy against a live API', () => {
  const email = `live-copy-${Date.now()}@example.com`
  const password = 'LiveCopy#2026'
  let token = ''
  let businessId = ''
  let tableId = ''
  let entryIds: string[] = []

  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${LIVE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`)
    return text ? JSON.parse(text) : undefined
  }

  // loaded after the address is known (the app reads it when it starts)
  let copy: typeof import('@/lib/offline/copy')
  let sync: typeof import('@/lib/sync')
  let localQuery: typeof import('@/lib/offline/local-query')
  let storage: typeof import('@/lib/offline/file-storage')

  beforeAll(async () => {
    process.env.EXPO_PUBLIC_API_URL = LIVE
    const session = jest.requireActual('@/lib/auth/session') as typeof import('@/lib/auth/session')
    copy = jest.requireActual('@/lib/offline/copy')
    sync = jest.requireActual('@/lib/sync')
    localQuery = jest.requireActual('@/lib/offline/local-query')
    storage = jest.requireActual('@/lib/offline/file-storage')

    const reg = await call('POST', '/auth/register', { email, password, name: 'Live Copy' })
    token = reg.accessToken
    session.setAccessToken(token)

    const business = await call('POST', '/businesses', { name: 'Live copy shop', currency: 'BDT' })
    businessId = business.id
    const home = await call('GET', `/businesses/${businessId}/home`)
    const accountId = home.accounts[0].id

    const rows = Array.from({ length: 230 }, (_, i) => ({
      date: `2026-10-${String((i % 27) + 1).padStart(2, '0')}`,
      type: i % 3 === 0 ? 'INCOME' : 'EXPENSE',
      amount: 100 + i,
      memo: `Entry ${i} ${i % 2 ? 'packaging' : 'rent'}`,
    }))
    await call('POST', `/businesses/${businessId}/accounts/${accountId}/transactions/bulk`, { rows })

    const table = await call('POST', `/businesses/${businessId}/tables`, { name: 'Orders' })
    tableId = table.id
    const fields = await call('GET', `/businesses/${businessId}/tables`)
    const own = fields.find((t: { id: string }) => t.id === tableId).fields as { id: string; name: string; type: string }[]
    // a new table comes with a few plain columns; use the first two
    const [a, b] = own
    await call('POST', `/businesses/${businessId}/tables/${tableId}/rows/bulk`, {
      rows: Array.from({ length: 120 }, (_, i) => ({ [a.id]: `Customer ${i}`, [b.id]: `Item ${i % 7}` })),
    })
    const page = (await call('GET', `/businesses/${businessId}/transactions/page?limit=100`)) as TransactionPage
    entryIds = page.items.map((e) => e.id)
  })

  afterAll(async () => {
    if (token) await call('DELETE', '/me', { confirmEmail: email }).catch((e) => console.warn('cleanup failed:', e.message))
  })

  it('downloads every entry and every row, in pages, and counts them', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    const report = await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    // a new business also starts with an empty Sheet1
    expect(report).toMatchObject({ tables: 2, rows: 120, entries: 230, capped: false })
    const entries = client.getQueryData<InfiniteData<TransactionPage>>(copy.offlineEntriesKey(businessId))
    expect(entries?.pages.length).toBe(3)
    expect(new Set(entries?.pages.flatMap((p) => p.items.map((e) => e.id))).size).toBe(230)
    // a second round right away asks for nothing new
    const again = await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    expect(again).toMatchObject({ rows: 120, entries: 230 })
  })

  it('finds an entry in the copy and searches it the way the screen does when offline', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    expect(copy.findCachedEntry(client, businessId, entryIds[0])?.id).toBe(entryIds[0])
    const all = client.getQueryData<InfiniteData<TransactionPage>>(copy.offlineEntriesKey(businessId))!.pages.flatMap((p) => p.items)
    const found = localQuery.filterEntries(all, { q: 'packaging', type: 'EXPENSE' })
    expect(found.length).toBeGreaterThan(20)
    expect(found.every((e) => e.type === 'EXPENSE' && (e.memo ?? '').includes('packaging'))).toBe(true)
  })

  it('follows a change on the server: the changes feed marks the table out of date and the copy fetches it again', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    await sync.syncBusiness(client, businessId) // the first ask only sets the starting point
    await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    const fields = (await call('GET', `/businesses/${businessId}/tables`)).find((t: { id: string }) => t.id === tableId).fields as { id: string }[]
    await call('POST', `/businesses/${businessId}/tables/${tableId}/rows`, { values: { [fields[0].id]: 'Brand new customer' } })
    const stale = await sync.syncBusiness(client, businessId)
    expect(stale).toBeGreaterThan(0)
    const report = await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    expect(report.rows).toBe(121)
    const rows = client.getQueryData<InfiniteData<EngineRows>>(['table-rows', businessId, tableId, ''])!
    expect(rows.pages.flatMap((p) => p.rows).length).toBe(121)
  })

  it('survives being saved to the phone file and loaded again, and stays small enough', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    const json = JSON.stringify(dehydrate(client))
    // 350 rows and entries is well under a megabyte
    expect(json.length).toBeLessThan(1_000_000)

    const files = new Map<string, string>()
    const open = (name: string) => ({
      get exists() {
        return files.has(name)
      },
      create: () => void files.set(name, ''),
      write: async (c: string) => void files.set(name, c),
      text: async () => files.get(name) ?? '',
      move: async (to: { name: string }, o?: { overwrite?: boolean }) => {
        if (files.has(to.name) && !o?.overwrite) throw new Error('exists')
        files.set(to.name, files.get(name) ?? '')
        files.delete(name)
      },
      delete: () => void files.delete(name),
      name,
    })
    const store = new storage.FileStorage(open as never)
    await store.setItem('books-query-cache-v2', json)
    const back = JSON.parse((await store.getItem('books-query-cache-v2')) as string)

    const fresh = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
    hydrate(fresh, back)
    expect(fresh.getQueryData<InfiniteData<TransactionPage>>(copy.offlineEntriesKey(businessId))?.pages.flatMap((p) => p.items).length).toBe(230)
    const total = ((await call('GET', `/businesses/${businessId}/tables/${tableId}/rows?limit=1`)) as EngineRows).total
    expect(fresh.getQueryData<InfiniteData<EngineRows>>(['table-rows', businessId, tableId, ''])?.pages.flatMap((p) => p.rows).length).toBe(total)
  })

  it('reads everything from the copy when the connection is gone', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true })
    const real = global.fetch
    global.fetch = (() => Promise.reject(new TypeError('Network request failed'))) as typeof fetch
    try {
      expect(client.getQueryData<InfiniteData<TransactionPage>>(copy.offlineEntriesKey(businessId))).toBeDefined()
      // a round with no connection changes nothing that is already held
      const report = await copy.downloadCopy(client, businessId, { canSeeBooks: true, full: true }).catch(() => null)
      const held = client.getQueryData<InfiniteData<TransactionPage>>(copy.offlineEntriesKey(businessId))!
      expect(held.pages.flatMap((p) => p.items).length).toBe(230)
      expect(report === null || report.entries === 230).toBe(true)
    } finally {
      global.fetch = real
    }
  })
})
