import { describe, expect, it, jest } from '@jest/globals'
import type { Category } from '../api/types'
import { cashbookAdapter, commitCashbookRows, type CashbookDeps } from './cashbook-adapter'
import type { CashbookImportRow } from './cashbook-import'
import { runnerOf } from './paste-import'

const categories: Category[] = [{ id: 'c-sales', name: 'Sales', type: 'INCOME', groupName: null, isSystem: false }]

function deps(over: Partial<CashbookDeps> = {}) {
  const calls: string[] = []
  const d: CashbookDeps = {
    createCategory: jest.fn(async (input: { name: string }) => {
      calls.push(`make:${input.name}`)
      return { id: `new-${input.name}` }
    }),
    deleteCategory: jest.fn(async (id: string) => void calls.push(`remove:${id}`)),
    bulk: jest.fn(async (rows: unknown[]) => {
      calls.push(`bulk:${rows.length}`)
      return { importBatchId: 'batch1', created: rows.length }
    }),
    undo: jest.fn(async () => undefined),
    ...over,
  }
  return { d, calls }
}

const row = (name: string | null, amount: number): CashbookImportRow => ({
  entry: { date: '2026-10-02', type: 'INCOME', amount, categoryId: name ? undefined : 'c-sales', memo: 'x' },
  date: '2026-10-02',
  amount,
  type: 'INCOME',
  memo: 'x',
  newCategory: name ? { name, type: 'INCOME' } : null,
})

describe('commitCashbookRows', () => {
  it('makes the new categories first, once each, then saves every entry in one request', async () => {
    const { d, calls } = deps()
    const result = await commitCashbookRows([row('Consulting', 10), row('Consulting', 20), row(null, 5)], d)
    expect(result).toEqual({ batchId: 'batch1', created: 3 })
    expect(calls).toEqual(['make:Consulting', 'bulk:3'])
    const sent = (d.bulk as jest.Mock).mock.calls[0][0] as { categoryId?: string }[]
    expect(sent.map((e) => e.categoryId)).toEqual(['new-Consulting', 'new-Consulting', 'c-sales'])
  })

  it('takes back the categories it made when the entries are refused, and says why', async () => {
    const { d, calls } = deps({
      bulk: jest.fn(async () => {
        throw new Error('The books are closed')
      }),
    })
    await expect(commitCashbookRows([row('Consulting', 10)], d)).rejects.toThrow('The books are closed')
    expect(calls).toEqual(['make:Consulting', 'remove:new-Consulting'])
  })
})

describe('cashbookAdapter through a runner', () => {
  it('reads pasted text rows, spots the ones already there, and explains the broken ones', () => {
    const { d } = deps()
    const runner = runnerOf(
      cashbookAdapter(categories, [{ id: 't1', accountId: 'a', date: '2026-10-02T00:00:00.000Z', memo: 'Paid', counterparty: null, amount: 100, type: 'INCOME', category: { id: 'c-sales', name: 'Sales' } }], d),
    )
    const results = runner.evaluate(
      [
        { date: '2 Oct 2026', desc: 'Paid', cat: 'Sales', inn: '100' },
        { date: '3 Oct 2026', desc: 'New one', cat: 'Sales', inn: '250.50' },
        { date: 'nonsense', desc: 'Bad', cat: 'Sales', inn: '5' },
        { date: '4 Oct 2026', desc: 'No category', cat: 'Unknown', inn: '5' },
      ],
      { createCategories: false },
    )
    expect(results.map((r) => r.status)).toEqual(['duplicate', 'ok', 'error', 'error'])
    expect(results[2]).toMatchObject({ message: 'Date: use a date like 12 May 2026.' })
    expect(results[3]).toMatchObject({ message: 'Category “Unknown” doesn\'t exist.' })
    expect(runner.summarize([(results[1] as { row: unknown }).row])).toBe('250.50 money in, 0.00 money out')
  })

  it('makes a new category on request, and keeps one kind for it', () => {
    const { d } = deps()
    const runner = runnerOf(cashbookAdapter(categories, [], d))
    const results = runner.evaluate(
      [
        { date: '3 Oct 2026', desc: 'a', cat: 'Gifts', inn: '10' },
        { date: '4 Oct 2026', desc: 'b', cat: 'Gifts', out: '5' },
      ],
      { createCategories: true },
    )
    expect(results[0].status).toBe('ok')
    expect(results[1]).toMatchObject({ status: 'error', message: '“Gifts” can\'t be both money in and money out.' })
  })
})
