import { runBenchmarks, syntheticCsv, syntheticEntries, syntheticRows, type BenchStorage } from './bench'
import { BUDGETS } from './perf'

const memory = (): BenchStorage => {
  const data = new Map<string, string>()
  return {
    setItem: async (k, v) => void data.set(k, v),
    getItem: async (k) => data.get(k) ?? null,
    removeItem: async (k) => void data.delete(k),
  }
}

describe('made-up data', () => {
  it('is big enough to mean something and has a stable shape', () => {
    expect(syntheticCsv(10).split('\n')).toHaveLength(11)
    expect(syntheticRows(5)[4].number).toBe(5)
    expect(syntheticEntries(7)).toHaveLength(7)
  })
})

describe('speed check', () => {
  // On a computer these are far faster than on a low-end phone. The point is to catch code that suddenly gets much
  // slower, and to prove every job works from start to finish.
  it('runs every job and stays inside the budgets on this computer', async () => {
    const results = await runBenchmarks({ storage: memory() })
    expect(results.map((r) => r.id)).toEqual([
      'parseSheet',
      'renderCells',
      'searchEntries',
      'saveCopy',
      'formatAmounts',
      'fileSpeed',
    ])
    console.log(results.map((r) => `${r.id} ${r.ms} ms (phone budget ${r.budget} ms)`).join('\n'))
    for (const r of results) expect(r.ms).toBeLessThanOrEqual(BUDGETS[r.id])
  }, 60_000)

  it('skips the file job when there is no storage, and reports each job as it finishes', async () => {
    const seen: string[] = []
    const results = await runBenchmarks({ rows: 50, entries: 50, tick: (t) => void seen.push(t.id) })
    expect(results.some((r) => r.id === 'fileSpeed')).toBe(false)
    expect(seen).toEqual(results.map((r) => r.id))
  })

  it('a job that breaks is reported as an error, not as a speed', async () => {
    const broken: BenchStorage = {
      setItem: async () => undefined,
      getItem: async () => 'something else',
      removeItem: async () => undefined,
    }
    await expect(runBenchmarks({ rows: 20, entries: 20, storage: broken })).rejects.toThrow('did not come back whole')
  })
})
