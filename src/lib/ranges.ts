import { addDays, todayIso } from './format'

// Date ranges for the reports. Days are the person's own calendar days as YYYY-MM-DD; the server reads them as UTC
// days (entry dates are UTC midnight), the same convention as every report.

export type RangePreset = 'thisMonth' | 'lastMonth' | 'thisYear' | 'last30' | 'all'
export const RANGE_PRESETS: RangePreset[] = ['thisMonth', 'lastMonth', 'last30', 'thisYear', 'all']

const pad = (n: number) => String(n).padStart(2, '0')

/** the last day of a month: 2026-02 → 2026-02-28 */
export function lastDayOf(year: number, month: number): string {
  return `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`
}

export interface DayRange {
  from: string
  to: string
}

/** The first day of "all time" for the reports (the server accepts anything from the year 2000). */
export const ALL_FROM = '2000-01-01'

export function presetRange(preset: RangePreset, today: string = todayIso()): DayRange {
  const [y, m] = today.split('-').map(Number)
  switch (preset) {
    case 'thisMonth':
      return { from: `${y}-${pad(m)}-01`, to: lastDayOf(y, m) }
    case 'lastMonth': {
      const prevYear = m === 1 ? y - 1 : y
      const prevMonth = m === 1 ? 12 : m - 1
      return { from: `${prevYear}-${pad(prevMonth)}-01`, to: lastDayOf(prevYear, prevMonth) }
    }
    case 'thisYear':
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    case 'last30':
      return { from: addDays(today, -29), to: today }
    case 'all':
      return { from: ALL_FROM, to: today }
  }
}

/** which preset a range is, if any (so the chip stays selected) */
export function presetOf(range: DayRange, today: string = todayIso()): RangePreset | null {
  return RANGE_PRESETS.find((p) => {
    const r = presetRange(p, today)
    return r.from === range.from && r.to === range.to
  }) ?? null
}

// ---------- months ('YYYY-MM') ----------

/** the 'YYYY-MM' that is `monthsBack - 1` months before this one, so a window of `monthsBack` months ends with this month */
export function defaultStartMonth(monthsBack: number, now: Date = new Date()): string {
  const index = now.getFullYear() * 12 + now.getMonth() - (monthsBack - 1)
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`
}

/** 'YYYY-MM' + n months */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + by
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** '2026-05' → 'May 2026' */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} ${y}`
}
