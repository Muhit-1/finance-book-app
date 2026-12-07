import { begin, BUDGETS, end, homeShown, judge, measured, resetPerf, sinceStart, timingsText } from './perf'

beforeEach(resetPerf)

describe('judge', () => {
  it('passes at the budget and fails above it', () => {
    expect(judge('openTable', BUDGETS.openTable).ok).toBe(true)
    expect(judge('openTable', BUDGETS.openTable + 1).ok).toBe(false)
    expect(judge('openTable', 12.6)).toMatchObject({ ms: 13, budget: BUDGETS.openTable })
  })
})

describe('screen timers', () => {
  it('measure from open to data, only the first time', () => {
    begin('openTable', 1000)
    end('openTable', 1450)
    begin('openTable', 5000)
    end('openTable', 9000)
    expect(measured()).toEqual([{ id: 'openTable', ms: 450, budget: BUDGETS.openTable, ok: true }])
  })

  it('an end with no begin is ignored', () => {
    end('openCashbook', 100)
    expect(measured()).toEqual([])
  })

  it('the cold start is counted once', () => {
    homeShown(sinceStart() + 0)
    const first = measured()[0].ms
    homeShown(Date.now() + 99_999)
    expect(measured()[0].ms).toBe(first)
  })

  it('writes the numbers as plain text', () => {
    const text = timingsText('Phone', [judge('openTable', 2000), judge('openCashbook', 300)])
    expect(text).toContain('SLOW openTable: 2000 ms')
    expect(text).toContain('ok   openCashbook: 300 ms')
  })
})
