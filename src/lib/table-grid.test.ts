import { alignOf, columnWidth, gridWidth, isDefaultColumnName, isWide, WIDE_FROM } from './table-grid'

describe('table grid', () => {
  it('is for a wide screen only', () => {
    expect(isWide(WIDE_FROM - 1)).toBe(false)
    expect(isWide(WIDE_FROM)).toBe(true)
    expect(isWide(1024)).toBe(true)
  })

  it('sizes a column by its type, widening for a long name but never past a limit', () => {
    expect(columnWidth({ type: 'MONEY', name: 'Total' })).toBe(130)
    expect(columnWidth({ type: 'TICK', name: 'A very long name for a tick box' })).toBe(72)
    expect(columnWidth({ type: 'TEXT', name: 'Customer delivery address and notes for the courier' })).toBe(260)
  })

  it('adds the columns up with the row number', () => {
    expect(gridWidth([{ type: 'MONEY', name: 'Total' }, { type: 'TICK', name: 'Paid' }])).toBe(48 + 130 + 72)
  })

  it('aligns numbers right, ticks centred and words left', () => {
    expect([alignOf('MONEY'), alignOf('NUMBER'), alignOf('FORMULA'), alignOf('TICK'), alignOf('TEXT'), alignOf('DATE')]).toEqual(['right', 'right', 'right', 'center', 'left', 'left'])
  })
})

describe('isDefaultColumnName', () => {
  it('recognises the names new columns start with, and only those', () => {
    expect(isDefaultColumnName('Column 1')).toBe(true)
    expect(isDefaultColumnName('Column 12')).toBe(true)
    expect(isDefaultColumnName('Customer')).toBe(false)
    expect(isDefaultColumnName('Column')).toBe(false)
    expect(isDefaultColumnName('My Column 3')).toBe(false)
  })
})
