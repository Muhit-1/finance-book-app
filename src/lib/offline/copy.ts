import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { accountsQueryOptions } from '../api/accounts'
import { api } from '../api/client'
import { categoriesQueryOptions, cashbookQueryOptions, homeQueryOptions } from '../api/hooks'
import { clientsQueryOptions, invoicesQueryOptions } from '../api/invoices'
import { rowsQueryOptions } from '../api/tables'
import type { EngineRows, EngineTable, Transaction, TransactionPage } from '../api/types'

// The phone's full copy of a business, for reading with no connection: every Cash book entry and every row of every
// table (up to the limits below), plus the small lists the screens need (home, categories, cash books, invoices,
// clients). It is not a second database: it is the same answers the screens ask for, kept whole, in the file that
// holds the saved answers. The server stays the authority (it works out formulas, links and balances), so a change
// on the server marks the affected answers out of date and they are fetched again; unchanged pages cost a few bytes.

export const ENTRY_PAGE = 100
export const MAX_ENTRY_PAGES = 50 // 5,000 entries
export const MAX_ROW_PAGES = 100 // 5,000 rows a table (pages of 50)
export const MAX_TABLES = 30
const FRESH_MS = 60_000

export const offlineEntriesKey = (businessId: string | undefined) => ['offline-entries', businessId] as const

/** The whole Cash book, newest first, in big pages. The Cash book screen reads this when it has no connection. */
export function offlineEntriesOptions(businessId: string | undefined) {
  return {
    queryKey: offlineEntriesKey(businessId),
    initialPageParam: '',
    queryFn: ({ pageParam }: { pageParam: string }) => {
      const params = new URLSearchParams({ limit: String(ENTRY_PAGE) })
      if (pageParam) params.set('cursor', pageParam)
      return api.get<TransactionPage>(`/businesses/${businessId}/transactions/page?${params.toString()}`)
    },
    getNextPageParam: (last: TransactionPage) => last.nextCursor ?? undefined,
  }
}

export interface CopyReport {
  at: string
  tables: number
  rows: number
  entries: number
  /** a table or the Cash book is larger than the limit, so only the newest part is kept */
  capped: boolean
}

function countRows(data: InfiniteData<EngineRows> | undefined): { loaded: number; total: number } {
  const pages = data?.pages ?? []
  return { loaded: pages.reduce((sum, page) => sum + page.rows.length, 0), total: pages.at(-1)?.total ?? 0 }
}

/**
 * Keeps the first page of every table and of the Cash book (cheap, always), and with `full` the whole of them.
 * Anything that fails is skipped: the next round tries again.
 */
export async function downloadCopy(
  queryClient: QueryClient,
  businessId: string,
  opts: { canSeeBooks: boolean; full: boolean },
): Promise<CopyReport> {
  const tables = (
    await queryClient.fetchQuery({
      queryKey: ['tables', businessId],
      queryFn: () => api.get<EngineTable[]>(`/businesses/${businessId}/tables`),
      staleTime: FRESH_MS,
    })
  ).filter((t) => t.kind === 'TABLE')
  const shown = tables.slice(0, MAX_TABLES)
  const pages = opts.full ? MAX_ROW_PAGES : 1

  // the small lists first: they make the home screen and the forms work offline
  const small: Promise<unknown>[] = [
    queryClient.prefetchQuery({ ...categoriesQueryOptions(businessId), staleTime: FRESH_MS }),
  ]
  if (opts.canSeeBooks) {
    small.push(
      queryClient.prefetchQuery({ ...homeQueryOptions(businessId), staleTime: FRESH_MS }),
      queryClient.prefetchQuery({ ...accountsQueryOptions(businessId), staleTime: FRESH_MS }),
      queryClient.prefetchQuery({ ...invoicesQueryOptions(businessId), staleTime: FRESH_MS }),
      queryClient.prefetchQuery({ ...clientsQueryOptions(businessId), staleTime: FRESH_MS }),
    )
  }
  await Promise.allSettled(small)

  // started lazily, a few at a time, so a big business does not open dozens of connections together
  const tasks: (() => Promise<unknown>)[] = shown.map(
    (t) => () =>
      queryClient.prefetchInfiniteQuery({ ...rowsQueryOptions(businessId, t.id), pages, staleTime: FRESH_MS }),
  )
  if (opts.canSeeBooks) {
    tasks.push(() =>
      queryClient.prefetchInfiniteQuery({
        ...cashbookQueryOptions(businessId, { q: '', type: undefined, accountId: undefined }),
        pages: 1,
        staleTime: FRESH_MS,
      }),
    )
    if (opts.full)
      tasks.push(() =>
        queryClient.prefetchInfiniteQuery({
          ...offlineEntriesOptions(businessId),
          pages: MAX_ENTRY_PAGES,
          staleTime: FRESH_MS,
        }),
      )
  }
  await settledInBatches(tasks, 3)

  const report: CopyReport = {
    at: new Date().toISOString(),
    tables: shown.length,
    rows: 0,
    entries: 0,
    capped: tables.length > MAX_TABLES,
  }
  if (opts.full) {
    for (const t of shown) {
      const { loaded, total } = countRows(
        queryClient.getQueryData<InfiniteData<EngineRows>>(rowsQueryOptions(businessId, t.id).queryKey),
      )
      report.rows += loaded
      if (loaded < total) report.capped = true
    }
    const entries = queryClient.getQueryData<InfiniteData<TransactionPage>>(offlineEntriesKey(businessId))
    report.entries = entries?.pages.reduce((sum, page) => sum + page.items.length, 0) ?? 0
    if ((entries?.pages.at(-1)?.total ?? 0) > report.entries) report.capped = true
  }
  return report
}

/** Runs the tasks `size` at a time and waits for all of them; a task that fails does not stop the others. */
export async function settledInBatches<T>(
  tasks: (() => Promise<T>)[],
  size: number,
): Promise<PromiseSettledResult<T>[]> {
  const out: PromiseSettledResult<T>[] = []
  for (let i = 0; i < tasks.length; i += size) {
    out.push(...(await Promise.allSettled(tasks.slice(i, i + size).map((run) => run()))))
  }
  return out
}

/** An entry from anything the phone already holds: the whole copy first, then the pages the Cash book loaded. */
export function findCachedEntry(
  queryClient: QueryClient,
  businessId: string | undefined,
  id: string | undefined,
): Transaction | undefined {
  if (!businessId || !id) return undefined
  const whole = queryClient.getQueryData<InfiniteData<TransactionPage>>(offlineEntriesKey(businessId))
  const hit = whole?.pages.flatMap((page) => page.items).find((entry) => entry.id === id)
  if (hit) return hit
  for (const [, data] of queryClient.getQueriesData<InfiniteData<TransactionPage>>({
    queryKey: ['cashbook', businessId],
  })) {
    const found = data?.pages.flatMap((page) => page.items).find((entry) => entry.id === id)
    if (found) return found
  }
  return undefined
}
