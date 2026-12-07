import { csvCell, safeFileName, toCsv } from './files'
import { fitWithin } from './pick'

jest.mock('expo-file-system', () => ({ File: class {}, Paths: { cache: '' } }))
jest.mock('expo-sharing', () => ({}))
jest.mock('expo-document-picker', () => ({}))
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }))
jest.mock('expo-image-picker', () => ({}))

describe('safeFileName', () => {
  it('keeps letters of any language and replaces the rest', () => {
    expect(safeFileName('Invoice #0042 / Linen Shop.pdf')).toBe('Invoice_0042_Linen_Shop.pdf')
    expect(safeFileName('হিসাব ২০২৬.csv')).toBe('হিসাব_২০২৬.csv')
  })
  it('never starts with a dot, and never comes out empty', () => {
    expect(safeFileName('../../etc/passwd')).toBe('etc_passwd')
    expect(safeFileName('///', 'report')).toBe('report')
  })
})

describe('csv', () => {
  it('quotes cells with commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(csvCell(12.5)).toBe('12.5')
  })

  it('stops a text cell from being read as a formula, but leaves numbers alone', () => {
    expect(csvCell('=HYPERLINK("x")', { text: true })).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+1 555', { text: true })).toBe("'+1 555")
    expect(csvCell(-40)).toBe('-40')
  })

  it('writes a header row, escapes only the text columns after it, and starts with a byte order mark', () => {
    const csv = toCsv(
      [
        ['Date', 'Memo', 'Amount'],
        ['2026-10-26', '=SUM(A1)', -5],
      ],
      [1],
    )
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv.slice(1).split('\n')).toEqual(['Date,Memo,Amount', "2026-10-26,'=SUM(A1),-5"])
  })
})

describe('fitWithin', () => {
  it('scales the longer side down to the limit and keeps the shape', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 })
  })
  it('never scales up', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1600, 900)).toEqual({ width: 1600, height: 900 })
  })
})
