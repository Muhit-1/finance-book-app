import type { EngineRow, TableField } from '@/lib/api/types'
import { buildBulkSet, bulkSetFields, bulkSetOptions, copyValues, toggleId } from './row-tools'

const f = (id: string, type: string, config: Record<string, unknown> = {}) => ({ id, name: id, type, config, position: 0, locked: false }) as unknown as TableField
const row = (id: string, values: Record<string, unknown>, version = 1) => ({ id, number: 1, version, values, cells: {} }) as EngineRow

describe('toggleId', () => {
  it('picks and unpicks without changing the old set', () => {
    const a = new Set(['x'])
    const b = toggleId(a, 'y')
    expect([...b].sort()).toEqual(['x', 'y'])
    expect([...a]).toEqual(['x'])
    expect([...toggleId(b, 'x')]).toEqual(['y'])
  })
})

describe('bulkSetFields', () => {
  it('offers choice columns that have choices, and tick boxes; nothing else', () => {
    const fields = [f('name', 'TEXT'), f('st', 'CHOICE', { options: ['New', 'Done'] }), f('empty', 'CHOICE', { options: [] }), f('paid', 'TICK'), f('amt', 'MONEY'), f('tot', 'FORMULA')]
    expect(bulkSetFields(fields).map((x) => x.id)).toEqual(['st', 'paid'])
  })
  it('lists what a column can be set to', () => {
    expect(bulkSetOptions(f('st', 'CHOICE', { options: ['New', 'Done'] })).map((o) => o.value)).toEqual(['New', 'Done'])
    expect(bulkSetOptions(f('paid', 'TICK')).map((o) => o.value)).toEqual([true, false])
  })
})

describe('buildBulkSet', () => {
  it('sets the column in every picked row only, with each row version', () => {
    const rows = [row('a', {}, 3), row('b', {}, 1), row('c', {}, 2)]
    expect(buildBulkSet(new Set(['a', 'c']), rows, 'st', 'Done')).toEqual([
      { id: 'a', values: { st: 'Done' }, version: 3 },
      { id: 'c', values: { st: 'Done' }, version: 2 },
    ])
    expect(buildBulkSet(new Set(), rows, 'st', 'Done')).toEqual([])
  })
})

describe('copyValues', () => {
  it('copies what a person typed, leaves out worked-out columns and empty ones, keeps links', () => {
    const fields = [f('name', 'TEXT'), f('amt', 'MONEY'), f('who', 'LINK'), f('none', 'TEXT'), f('tot', 'FORMULA'), f('no', 'AUTO')]
    const r = row('a', { name: 'Tea', amt: 120, who: ['p1'], none: null, tot: 99, no: 'ORD-1' })
    expect(copyValues(fields, r)).toEqual({ name: 'Tea', amt: 120, who: ['p1'] })
  })
  it('keeps a false tick box and a zero', () => {
    const fields = [f('paid', 'TICK'), f('q', 'NUMBER')]
    expect(copyValues(fields, row('a', { paid: false, q: 0 }))).toEqual({ paid: false, q: 0 })
  })
})
