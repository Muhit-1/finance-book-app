import type { TableField } from '@/lib/api/types'
import { cleanFormat, formatDateWith, formatNumber, formatParts, hasFormat, readFormat } from './field-format'

const field = (format: unknown) => ({ config: { format } }) as unknown as TableField

describe('readFormat', () => {
  it('keeps only valid settings', () => {
    expect(readFormat(field({ decimals: 2, dateFormat: 'dmy', align: 'right', thousands: false, junk: 1 }))).toEqual({ decimals: 2, dateFormat: 'dmy', align: 'right', thousands: false })
    expect(readFormat(field({ decimals: 9, dateFormat: 'x', align: 'up', thousands: 'yes' }))).toEqual({})
    expect(readFormat(field(null))).toEqual({})
    expect(readFormat(field([1]))).toEqual({})
    expect(hasFormat(field({ decimals: 0 }))).toBe(true)
    expect(hasFormat(field({}))).toBe(false)
  })
})

describe('formatNumber', () => {
  it('uses the decimals and the commas', () => {
    expect(formatNumber(1234.5, {}, 2)).toBe('1,234.50')
    expect(formatNumber(1234.5, { decimals: 0 }, 2)).toBe('1,235')
    expect(formatNumber(1234.5, { thousands: false }, 2)).toBe('1234.50')
    expect(formatNumber(-0.001, {}, 2)).toBe('0.00')
    expect(formatNumber(-5, {}, 0)).toBe('-5')
  })
})

describe('formatDateWith', () => {
  it('writes the four styles and leaves other text alone', () => {
    expect(formatDateWith('2026-10-05', 'iso')).toBe('2026-10-05')
    expect(formatDateWith('2026-10-05', 'dmy')).toBe('05/10/2026')
    expect(formatDateWith('2026-10-05', 'mdy')).toBe('10/05/2026')
    expect(formatDateWith('2026-10-05', 'long')).toBe('5 Oct 2026')
    expect(formatDateWith('soon', 'long')).toBe('soon')
  })
})

describe('cleanFormat and formatParts', () => {
  it('drops empty settings, so an empty format clears the old one', () => {
    expect(cleanFormat({ decimals: undefined, align: undefined })).toEqual({})
    expect(cleanFormat({ decimals: 0, thousands: false })).toEqual({ decimals: 0, thousands: false })
  })
  it('offers numbers for money and number, dates for date', () => {
    expect(formatParts('MONEY')).toEqual({ decimals: true, thousands: true, date: false })
    expect(formatParts('DATE')).toEqual({ decimals: false, thousands: false, date: true })
    expect(formatParts('TEXT')).toEqual({ decimals: false, thousands: false, date: false })
  })
})
