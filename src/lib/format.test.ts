import { ago, addDays, formatAmount, formatDay, formatMoney, isIsoDay, parseAmount, todayIso } from './format'

describe('money', () => {
  it('groups thousands and always shows two decimals', () => {
    expect(formatAmount(0)).toBe('0.00')
    expect(formatAmount(1234.5)).toBe('1,234.50')
    expect(formatAmount(1234567.891)).toBe('1,234,567.89')
    expect(formatAmount(-2200)).toBe('-2,200.00')
  })

  it('does not show a minus for a value that rounds to nothing', () => {
    expect(formatAmount(-0.001)).toBe('0.00')
  })

  it('puts the currency in front, minus first', () => {
    expect(formatMoney(2200, 'BDT')).toBe('৳2,200.00')
    expect(formatMoney(-15.5, 'USD')).toBe('-$15.50')
    expect(formatMoney(10, 'JPY')).toBe('JPY 10.00')
  })

  it('reads what a person typed into a number with at most two decimals', () => {
    expect(parseAmount('1200')).toBe(1200)
    expect(parseAmount(' 1,200.5 ')).toBe(1200.5)
    expect(parseAmount('.75')).toBe(0.75)
    expect(parseAmount('0.1')).toBe(0.1)
  })

  it('refuses anything else, so the server never gets a surprise', () => {
    for (const bad of ['', 'abc', '1.234', '1e5', '-5', '12 34', '1.', '1,2,3x', '99999999999999']) expect(parseAmount(bad)).toBeNull()
  })
})

describe('days', () => {
  it('shows the server’s UTC midnight dates by their own day', () => {
    expect(formatDay('2026-10-25T00:00:00.000Z')).toBe('25 Oct 2026')
    expect(formatDay('2026-01-05')).toBe('5 Jan 2026')
    expect(formatDay('not a date')).toBe('not a date')
  })

  it('moves a day at a time across months and years', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('knows a real day', () => {
    expect(isIsoDay('2026-10-25')).toBe(true)
    expect(isIsoDay('2026-02-30')).toBe(false)
    expect(isIsoDay('25/10/2026')).toBe(false)
  })

  it('today is the person’s own calendar day', () => {
    expect(todayIso(new Date(2026, 9, 5, 23, 59))).toBe('2026-10-05')
  })
})

describe('ago', () => {
  const now = new Date('2026-10-26T12:00:00Z').getTime()
  it('says today, yesterday, or how many days', () => {
    expect(ago('2026-10-26T01:00:00Z', now)).toBe('today')
    expect(ago('2026-10-25T08:00:00Z', now)).toBe('yesterday')
    expect(ago('2026-10-20T12:00:00Z', now)).toBe(6)
  })
})
