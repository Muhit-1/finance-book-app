import type { EngineRow, TableField } from './api/types'
import { cardLines, cellText } from './table-cards'

const f = (id: string, name: string, type: TableField['type']): TableField => ({ id, name, type, config: {} })
const fields = [f('no', 'Order no.', 'AUTO'), f('who', 'Customer', 'TEXT'), f('total', 'Total', 'FORMULA'), f('sub', 'Subtotal', 'MONEY'), f('on', 'Order date', 'DATE'), f('paid', 'Paid', 'TICK'), f('by', 'Paid by', 'LINK'), f('note', 'Notes', 'TEXT')]

const row = (over: Partial<EngineRow> = {}): EngineRow => ({
  id: 'r1',
  number: 7,
  version: 1,
  values: { who: 'Mira', sub: 1000, on: '2026-10-02', paid: true, note: '' },
  cells: { no: { v: 'ORD-0007' }, total: { v: 1100 }, by: { v: 'Business money', ids: ['x'] } },
  ...over,
})

describe('a table row as a card', () => {
  it('shows money with the currency, dates by their day, ticks as a check', () => {
    expect(cellText(fields[3], row(), 'BDT')).toBe('৳1,000.00')
    expect(cellText(fields[4], row(), 'BDT')).toBe('2 Oct 2026')
    expect(cellText(fields[5], row(), 'BDT')).toBe('✓')
  })

  it('reads a worked-out column from the server’s answer, not from the stored values', () => {
    expect(cellText(fields[2], row(), 'BDT')).toBe('1100')
    expect(cellText(fields[0], row(), 'BDT')).toBe('ORD-0007')
    expect(cellText(fields[6], row(), 'BDT')).toBe('Business money')
  })

  it('shows the server’s error text for a formula that could not be worked out', () => {
    const broken = row({ cells: { total: { v: null, e: 'Can’t divide by 0.' } } })
    expect(cellText(fields[2], broken, 'BDT')).toBe('Can’t divide by 0.')
  })

  it('leaves an empty cell empty', () => {
    expect(cellText(fields[7], row(), 'BDT')).toBe('')
  })

  it('uses the first text column as the title and keeps the next filled columns as lines (at most four)', () => {
    const card = cardLines({ fields }, row(), 'BDT')
    expect(card.title).toBe('Mira')
    expect(card.lines.map((l) => l.name)).toEqual(['Order no.', 'Total', 'Subtotal', 'Order date'])
  })

  it('falls back to the row number when the title is empty', () => {
    const card = cardLines({ fields }, row({ values: { who: '' } }), 'BDT')
    expect(card.title).toBe('#7')
  })
})
