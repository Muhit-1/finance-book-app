// Money and dates the way the server sends them. The app never works money out for saving: it only shows the
// server's numbers (whole cents) and turns what a person typed into a number the server will check again.

const SYMBOL: Record<string, string> = { BDT: '৳', USD: '$', EUR: '€', CNY: '¥' }

/** 1234.5 → "1,234.50" (grouping by thousands, always two decimals) */
export function formatAmount(value: number): string {
  const cents = Math.round(Math.abs(value) * 100)
  const whole = Math.floor(cents / 100)
  const fraction = String(cents % 100).padStart(2, '0')
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${value < 0 && cents > 0 ? '-' : ''}${grouped}.${fraction}`
}

export function formatMoney(value: number, currency = 'BDT'): string {
  const text = formatAmount(value)
  const symbol = SYMBOL[currency] ?? `${currency} `
  return text.startsWith('-') ? `-${symbol}${text.slice(1)}` : `${symbol}${text}`
}

/** What a person typed ("1,200.5", " 90 ") → a number with at most two decimals, or null */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(/,/g, '')
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(t) && !/^\d{0,12}\.\d{1,2}$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** The server's dates are UTC midnight: they are shown by their UTC day, so nothing slips a day in Dhaka. */
export function formatDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

export function todayIso(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  // the person's own calendar day
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/** "2026-10-31" + 1 → "2026-11-01" */
export function addDays(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days))
  return d.toISOString().slice(0, 10)
}

export function isIsoDay(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return false
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])
}

/** how long ago: 'today', 'yesterday' or a number of days */
export function ago(iso: string, now: number = Date.now()): 'today' | 'yesterday' | number {
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days
}
