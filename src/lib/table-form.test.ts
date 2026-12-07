import type { EngineRow, TableField } from './api/types'
import { buildRowValues, draftFromRow, editableFields, emptyDraft, isIsoDate, rowLabel } from './table-form'

const f = (id: string, name: string, type: TableField['type'], config: Record<string, unknown> = {}): TableField => ({ id, name, type, config })
const table = {
  fields: [f('no', 'No.', 'AUTO'), f('who', 'Customer', 'TEXT'), f('qty', 'Quantity', 'NUMBER'), f('price', 'Price', 'MONEY'), f('total', 'Total', 'FORMULA'), f('on', 'Date', 'DATE'), f('st', 'Status', 'CHOICE', { options: ['New', 'Done'] }), f('paid', 'Paid', 'TICK'), f('by', 'Paid by', 'LINK', { targetTableId: 't2', multiple: false })],
}
const row = (values: Record<string, unknown>): EngineRow => ({ id: 'r1', number: 4, version: 2, values, cells: {} })

describe('which columns a person fills in', () => {
  it('leaves out the ones the server works out', () => {
    expect(editableFields(table).map((x) => x.id)).toEqual(['who', 'qty', 'price', 'on', 'st', 'paid', 'by'])
  })
  it('starts empty: blank text, an unticked box, no link', () => {
    expect(emptyDraft(table)).toEqual({ who: '', qty: '', price: '', on: '', st: '', paid: false, by: [] })
  })
})

describe('buildRowValues for a new row', () => {
  it('sends only what was filled in, cleaned the way the server does', () => {
    const draft = { ...emptyDraft(table), who: 'Mira', qty: '1,200', price: '19.999', on: ' 2026-10-02 ', st: 'Done', paid: true, by: ['p1'] }
    expect(buildRowValues(table, draft)).toEqual({ ok: true, changed: 7, values: { who: 'Mira', qty: 1200, price: 20, on: '2026-10-02', st: 'Done', paid: true, by: ['p1'] } })
  })

  it('sends an empty row as nothing at all', () => {
    expect(buildRowValues(table, emptyDraft(table))).toEqual({ ok: true, changed: 0, values: {} })
  })

  it('names each wrong column', () => {
    const draft = { ...emptyDraft(table), qty: 'lots', on: '2026-02-30', st: 'Maybe', price: '1e15', by: ['a', 'b'] }
    expect(buildRowValues(table, draft)).toEqual({ ok: false, errors: { qty: 'rows.notNumber', on: 'rows.notDate', st: 'rows.notAChoice', price: 'rows.tooLarge', by: 'rows.oneLinkOnly' } })
  })

  it('refuses text past the server limit', () => {
    expect(buildRowValues(table, { ...emptyDraft(table), who: 'x'.repeat(4001) })).toEqual({ ok: false, errors: { who: 'entry.tooLong' } })
  })

  it('lets a link column that allows several take several', () => {
    const multi = { fields: [f('by', 'People', 'LINK', { targetTableId: 't2', multiple: true })] }
    expect(buildRowValues(multi, { by: ['a', 'b'] })).toEqual({ ok: true, changed: 1, values: { by: ['a', 'b'] } })
  })
})

describe('buildRowValues for a change', () => {
  const original = row({ who: 'Mira', qty: 3, price: 10, on: '2026-10-02', st: 'New', paid: false, by: ['p1'] })

  it('sends only the columns that changed', () => {
    const draft = { ...draftFromRow(table, original), qty: '4', paid: true }
    expect(buildRowValues(table, draft, original)).toEqual({ ok: true, changed: 2, values: { qty: 4, paid: true } })
  })

  it('sends nothing when nothing changed', () => {
    expect(buildRowValues(table, draftFromRow(table, original), original)).toEqual({ ok: true, changed: 0, values: {} })
  })

  it('sends an emptied column as null so it can be cleared', () => {
    const draft = { ...draftFromRow(table, original), who: '', by: [] as string[] }
    expect(buildRowValues(table, draft, original)).toEqual({ ok: true, changed: 2, values: { who: null, by: [] } })
  })

  it('reads a number written as 10 or 10.00 as the same', () => {
    const draft = { ...draftFromRow(table, original), price: '10.00' }
    expect(buildRowValues(table, draft, original)).toMatchObject({ ok: true, changed: 0 })
  })
})

describe('draftFromRow', () => {
  it('opens a row with its values as text, a tick as a tick and a link as its ids', () => {
    expect(draftFromRow(table, row({ who: 'A', qty: 3, paid: true, by: ['p1'] }))).toMatchObject({ who: 'A', qty: '3', paid: true, by: ['p1'], price: '' })
  })
})

describe('isIsoDate', () => {
  it('accepts a real day between 1900 and 2200 only', () => {
    expect(isIsoDate('2026-10-25')).toBe(true)
    expect(isIsoDate('2026-02-29')).toBe(false)
    expect(isIsoDate('1899-12-31')).toBe(false)
    expect(isIsoDate('25/10/2026')).toBe(false)
  })
})

describe('rowLabel', () => {
  it('names a row by its first text column, else its number', () => {
    expect(rowLabel(table, row({ who: 'Mira' }), 'BDT')).toBe('Mira')
    expect(rowLabel(table, row({}), 'BDT')).toBe('#4')
  })
})
