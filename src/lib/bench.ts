import type { EngineRow, TableField, Transaction } from './api/types'
import { formatAmount } from './format'
import { buildPlan } from './import/xl/xl-plan'
import { analyzeSheets } from './import/xl/xl-pipeline'
import { readCsv } from './import/xl/read'
import { filterEntries } from './offline/local-query'
import { judge, type Timing } from './perf'
import { cellText } from './table-cards'

// A speed check that runs the app's heavy jobs on made-up data, on whatever phone it is opened on: reading a big
// spreadsheet, drawing the text of a big table, searching a big Cash book, saving and loading the copy of the books,
// and writing a file. The same jobs run in the tests (on a computer) so a slowdown in the code is caught early; the
// real answer for a low-end phone is the one the Speed screen shows on that phone.

// a little under the import limit of 3,000 rows (the header row counts)
export const BENCH_ROWS = 2900
export const BENCH_ENTRIES = 5000

const NAMES = [
  'Rahim Traders',
  'Karim Store',
  'Nora Boutique',
  'Blue Bird Print',
  'Sundarban Supplies',
  'Padma Cargo',
]
const pick = <T>(list: T[], i: number) => list[i % list.length]
const day = (i: number) => `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`

/** a CSV like a shop order sheet */
export function syntheticCsv(rows: number): string {
  const lines = ['Order date,Customer,Item,Qty,Unit price,Line total,Status,Remark']
  for (let i = 0; i < rows; i++) {
    lines.push(
      [
        day(i),
        pick(NAMES, i),
        `Item ${i % 40}`,
        1 + (i % 5),
        100 + (i % 17) * 25,
        (1 + (i % 5)) * (100 + (i % 17) * 25),
        pick(['Delivered', 'Pending', 'Cancelled'], i),
        `Order note ${i}`,
      ].join(','),
    )
  }
  return lines.join('\n')
}

const FIELDS: TableField[] = [
  { id: 'f0', name: 'Date', type: 'DATE', config: {} },
  { id: 'f1', name: 'Customer', type: 'TEXT', config: {} },
  { id: 'f2', name: 'Item', type: 'TEXT', config: {} },
  { id: 'f3', name: 'Quantity', type: 'NUMBER', config: {} },
  { id: 'f4', name: 'Price', type: 'MONEY', config: {} },
  { id: 'f5', name: 'Total', type: 'MONEY', config: {} },
  { id: 'f6', name: 'Status', type: 'CHOICE', config: {} },
  { id: 'f7', name: 'Note', type: 'TEXT', config: {} },
]

export function syntheticRows(count: number): EngineRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    number: i + 1,
    version: 1,
    values: {
      f0: day(i),
      f1: pick(NAMES, i),
      f2: `Item ${i % 40}`,
      f3: 1 + (i % 5),
      f4: 100 + (i % 17) * 25,
      f5: (1 + (i % 5)) * (100 + (i % 17) * 25),
      f6: pick(['Delivered', 'Pending', 'Cancelled'], i),
      f7: `Order note ${i}`,
    },
    cells: {},
  }))
}

export function syntheticEntries(count: number): Transaction[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i}`,
    accountId: 'a1',
    date: `${day(i)}T00:00:00.000Z`,
    memo: `Payment ${i} for ${pick(['packaging', 'delivery', 'rent', 'printing', 'salary'], i)}`,
    counterparty: pick(NAMES, i),
    amount: 50 + (i % 997) * 3.25,
    type: i % 3 === 0 ? ('INCOME' as const) : ('EXPENSE' as const),
    category: { id: `c${i % 9}`, name: pick(['Sales', 'Supplies', 'Transport', 'Rent'], i) },
  }))
}

/** The little the speed check needs from a file store (the real one on the phone, a fake in tests). */
export interface BenchStorage {
  setItem(key: string, value: string): Promise<void>
  getItem(key: string): Promise<string | null>
  removeItem(key: string): Promise<void>
}

export type BenchId = 'parseSheet' | 'renderCells' | 'searchEntries' | 'saveCopy' | 'fileSpeed' | 'formatAmounts'

export interface BenchOptions {
  now?: () => number
  storage?: BenchStorage
  rows?: number
  entries?: number
  /** called between jobs, so a screen can update (and the phone does not look frozen) */
  tick?: (done: Timing) => void | Promise<void>
}

async function time(id: BenchId, now: () => number, job: () => void | Promise<void>): Promise<Timing> {
  const from = now()
  await job()
  return judge(id, now() - from)
}

export async function runBenchmarks(options: BenchOptions = {}): Promise<Timing[]> {
  const now = options.now ?? (() => performance.now())
  const rowCount = options.rows ?? BENCH_ROWS
  const entryCount = options.entries ?? BENCH_ENTRIES
  const csv = syntheticCsv(rowCount)
  const rows = syntheticRows(rowCount)
  const entries = syntheticEntries(entryCount)
  const results: Timing[] = []
  const done = async (timing: Timing) => {
    results.push(timing)
    await options.tick?.(timing)
  }

  await done(
    await time('parseSheet', now, () => {
      const read = readCsv(csv, 'orders.csv')
      if (!read.ok) throw new Error(`the made-up sheet could not be read: ${read.message}`)
      const analysis = analyzeSheets(read.sheets)
      const plan = buildPlan(analysis, Object.fromEntries(analysis.tables.map((t) => [t.name, true])))
      // the made-up sheet must become a table (not a Cash book list), or the job would time nothing
      if (plan.tables.length === 0) throw new Error('the made-up sheet did not become a table')
    }),
  )

  await done(
    await time('renderCells', now, () => {
      let length = 0
      for (const row of rows) for (const field of FIELDS) length += cellText(field, row, 'BDT').length
      if (length === 0) throw new Error('nothing was drawn')
    }),
  )

  await done(
    await time('searchEntries', now, () => {
      filterEntries(entries, { q: 'packaging rahim', type: 'EXPENSE' })
    }),
  )

  await done(
    await time('saveCopy', now, () => {
      const copy = JSON.stringify({ entries, rows })
      const back = JSON.parse(copy) as { entries: unknown[] }
      if (back.entries.length !== entries.length) throw new Error('the copy did not come back whole')
    }),
  )

  await done(
    await time('formatAmounts', now, () => {
      let length = 0
      for (let i = 0; i < 50_000; i++) length += formatAmount(i * 1.37).length
      if (length === 0) throw new Error('nothing was formatted')
    }),
  )

  if (options.storage) {
    const storage = options.storage
    const blob = JSON.stringify({ entries: entries.slice(0, 2500), rows: rows.slice(0, 2500) })
    await done(
      await time('fileSpeed', now, async () => {
        await storage.setItem('speed-check', blob)
        const back = await storage.getItem('speed-check')
        await storage.removeItem('speed-check')
        if (back !== blob) throw new Error('the file did not come back whole')
      }),
    )
  }
  return results
}
