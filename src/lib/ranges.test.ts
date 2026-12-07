import { ALL_FROM, defaultStartMonth, lastDayOf, monthLabel, presetOf, presetRange, shiftMonth } from './ranges'

describe('presetRange', () => {
  it('this month runs from the 1st to the last day, including February in a leap year', () => {
    expect(presetRange('thisMonth', '2026-10-26')).toEqual({ from: '2026-10-01', to: '2026-10-31' })
    expect(presetRange('thisMonth', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(presetRange('thisMonth', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })

  it('last month steps back over a year boundary', () => {
    expect(presetRange('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(presetRange('lastMonth', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })

  it('the last 30 days include today and end on it', () => {
    expect(presetRange('last30', '2026-10-26')).toEqual({ from: '2026-09-27', to: '2026-10-26' })
  })

  it('this year and all time', () => {
    expect(presetRange('thisYear', '2026-10-26')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(presetRange('all', '2026-10-26')).toEqual({ from: ALL_FROM, to: '2026-10-26' })
  })

  it('knows which preset a range is', () => {
    expect(presetOf({ from: '2026-10-01', to: '2026-10-31' }, '2026-10-26')).toBe('thisMonth')
    expect(presetOf({ from: '2026-10-02', to: '2026-10-31' }, '2026-10-26')).toBeNull()
  })
})

describe('months', () => {
  it('a window of twelve months ends with this month', () => {
    expect(defaultStartMonth(12, new Date(2026, 9, 26))).toBe('2025-11')
    expect(defaultStartMonth(6, new Date(2026, 2, 5))).toBe('2025-10')
    expect(defaultStartMonth(1, new Date(2026, 9, 26))).toBe('2026-10')
  })
  it('shifts across years in both directions', () => {
    expect(shiftMonth('2026-11', 3)).toBe('2027-02')
    expect(shiftMonth('2026-02', -3)).toBe('2025-11')
  })
  it('names a month', () => {
    expect(monthLabel('2026-05')).toBe('May 2026')
  })
  it('finds the last day', () => {
    expect(lastDayOf(2026, 4)).toBe('2026-04-30')
    expect(lastDayOf(2024, 2)).toBe('2024-02-29')
  })
})
