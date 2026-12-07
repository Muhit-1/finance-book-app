import type { EngineTable, TableField } from './api/types'
import { amountFields, buildColumn, buildFilter, buildRule, checkFnRows, columnDraftFrom, dateFields, emptyColumn, emptyRule, filterValue, fnsFor, linkTargets, lookupFields, newFnRow, opsFor, rollupSources, setFnCell } from './table-design'

const f = (id: string, name: string, type: TableField['type'], config: Record<string, unknown> = {}): TableField => ({ id, name, type, config })
const tbl = (id: string, name: string, fields: TableField[], kind: EngineTable['kind'] = 'TABLE'): EngineTable => ({ id, name, kind, color: null, rowCount: 0, canEdit: true, canDesign: true, fields, rules: [] })

const customers = tbl('t-cust', 'Customers', [f('c-name', 'Name', 'TEXT'), f('c-city', 'City', 'TEXT')])
const orders = tbl('t-ord', 'Orders', [f('o-no', 'Order no.', 'AUTO'), f('o-who', 'Customer', 'LINK', { targetTableId: 't-cust', multiple: false }), f('o-total', 'Total', 'MONEY'), f('o-on', 'Date', 'DATE'), f('o-st', 'Status', 'CHOICE', { options: ['New', 'Done'] })])
const cash = tbl('t-cash', 'Cash book', [], 'LEDGER')
const all = [customers, orders, cash]
const ctx = { tables: all, table: orders }

describe('buildColumn', () => {
  it('needs a name that is free, short and has no { } [ ]', () => {
    expect(buildColumn({ ...emptyColumn(), name: ' ' }, ctx)).toEqual({ ok: false, errors: { name: 'columns.nameRequired' } })
    expect(buildColumn({ ...emptyColumn(), name: 'total' }, ctx)).toEqual({ ok: false, errors: { name: 'columns.nameTaken' } })
    expect(buildColumn({ ...emptyColumn(), name: 'a{b}' }, ctx)).toEqual({ ok: false, errors: { name: 'columns.nameChars' } })
    expect(buildColumn({ ...emptyColumn(), name: 'x'.repeat(61) }, ctx)).toEqual({ ok: false, errors: { name: 'columns.nameTooLong' } })
  })

  it('lets a column keep its own name when it is edited', () => {
    expect(buildColumn({ ...emptyColumn(), name: 'Total', type: 'MONEY' }, { ...ctx, fieldId: 'o-total' })).toMatchObject({ ok: true, name: 'Total' })
  })

  it('makes a choice list from lines, dropping blanks and repeats', () => {
    expect(buildColumn({ ...emptyColumn(), name: 'Size', type: 'CHOICE', options: 'S\n M \n\nS\nL' }, ctx)).toEqual({ ok: true, name: 'Size', type: 'CHOICE', config: { options: ['S', 'M', 'L'] } })
    expect(buildColumn({ ...emptyColumn(), name: 'Size', type: 'CHOICE', options: '' }, ctx)).toMatchObject({ ok: false, errors: { options: 'columns.optionsRequired' } })
  })

  it('links only to the person’s own tables, not the Cash book', () => {
    expect(linkTargets(all).map((t) => t.id)).toEqual(['t-cust', 't-ord'])
    expect(buildColumn({ ...emptyColumn(), name: 'Boss', type: 'LINK', targetTableId: 't-cash' }, ctx)).toMatchObject({ ok: false, errors: { target: 'columns.targetRequired' } })
    expect(buildColumn({ ...emptyColumn(), name: 'Boss', type: 'LINK', targetTableId: 't-cust', multiple: true }, ctx)).toEqual({ ok: true, name: 'Boss', type: 'LINK', config: { targetTableId: 't-cust', multiple: true } })
  })

  it('shows a column of the linked table (lookup) and checks both choices', () => {
    expect(lookupFields(all, orders, 'o-who').map((x) => x.id)).toEqual(['c-name', 'c-city'])
    expect(buildColumn({ ...emptyColumn(), name: 'City', type: 'LOOKUP', linkFieldId: 'o-who', lookupFieldId: 'c-city' }, ctx)).toEqual({ ok: true, name: 'City', type: 'LOOKUP', config: { linkFieldId: 'o-who', fieldId: 'c-city' } })
    expect(buildColumn({ ...emptyColumn(), name: 'City', type: 'LOOKUP', linkFieldId: '', lookupFieldId: 'c-city' }, ctx)).toMatchObject({ ok: false, errors: { link: 'columns.linkRequired' } })
    expect(buildColumn({ ...emptyColumn(), name: 'City', type: 'LOOKUP', linkFieldId: 'o-who', lookupFieldId: 'nope' }, ctx)).toMatchObject({ ok: false, errors: { lookup: 'columns.lookupRequired' } })
  })

  it('adds up rows of another table that link here (rollup)', () => {
    const forCustomers = { tables: all, table: customers }
    const sources = rollupSources(all, customers)
    expect(sources.map((s) => [s.table.id, s.via.map((v) => v.id)])).toEqual([['t-ord', ['o-who']]])
    expect(buildColumn({ ...emptyColumn(), name: 'Spent', type: 'ROLLUP', sourceTableId: 't-ord', viaFieldId: 'o-who', rollupFieldId: 'o-total', how: 'sum' }, forCustomers)).toEqual({
      ok: true, name: 'Spent', type: 'ROLLUP', config: { sourceTableId: 't-ord', viaFieldId: 'o-who', fieldId: 'o-total', how: 'sum' },
    })
    expect(buildColumn({ ...emptyColumn(), name: 'Spent', type: 'ROLLUP', sourceTableId: 't-cust' }, forCustomers)).toMatchObject({ ok: false, errors: { source: 'columns.sourceRequired' } })
  })

  it('needs text for a formula and keeps it as typed', () => {
    expect(buildColumn({ ...emptyColumn(), name: 'Double', type: 'FORMULA', formula: '' }, ctx)).toMatchObject({ ok: false, errors: { formula: 'columns.formulaRequired' } })
    expect(buildColumn({ ...emptyColumn(), name: 'Double', type: 'FORMULA', formula: '{Total} * 2' }, ctx)).toMatchObject({ ok: true, config: { formula: '{Total} * 2' } })
  })

  it('opens an existing column as a draft', () => {
    expect(columnDraftFrom(orders.fields[4])).toMatchObject({ name: 'Status', type: 'CHOICE', options: 'New\nDone' })
    expect(columnDraftFrom(orders.fields[1])).toMatchObject({ type: 'LINK', targetTableId: 't-cust', multiple: false })
  })
})

describe('buildRule (Posts to Cash book)', () => {
  it('starts with the first amount column and the first date column', () => {
    expect(emptyRule(orders)).toEqual({ amountFieldId: 'o-total', dateFieldId: 'o-on', direction: 'IN', conditions: [], category: '', description: '' })
    expect(amountFields(orders).map((x) => x.id)).toEqual(['o-total'])
    expect(dateFields(orders).map((x) => x.id)).toEqual(['o-on'])
  })

  it('needs an amount column, and only accepts a date column for the date', () => {
    expect(buildRule({ ...emptyRule(orders), amountFieldId: 'o-who' }, orders)).toEqual({ ok: false, errors: { amount: 'rules.amountRequired' } })
    expect(buildRule({ ...emptyRule(orders), dateFieldId: 'o-total' }, orders)).toEqual({ ok: false, errors: { date: 'rules.dateInvalid' } })
    expect(buildRule({ ...emptyRule(orders), dateFieldId: null }, orders)).toMatchObject({ ok: true })
  })

  it('allows up to five conditions on columns of this table', () => {
    const c = { fieldId: 'o-st', op: 'eq' as const, value: 'Done' }
    expect(buildRule({ ...emptyRule(orders), conditions: [c] }, orders)).toMatchObject({ ok: true })
    expect(buildRule({ ...emptyRule(orders), conditions: Array(6).fill(c) }, orders)).toMatchObject({ ok: false, errors: { conditions: 'rules.tooManyConditions' } })
    expect(buildRule({ ...emptyRule(orders), conditions: [{ fieldId: 'zzz', op: 'eq' }] }, orders)).toMatchObject({ ok: false, errors: { conditions: 'rules.conditionInvalid' } })
  })

  it('trims the category and description and limits their length', () => {
    expect(buildRule({ ...emptyRule(orders), category: ' Sales ', description: ' Order ' }, orders)).toMatchObject({ ok: true, config: { category: 'Sales', description: 'Order' } })
    expect(buildRule({ ...emptyRule(orders), category: 'x'.repeat(61) }, orders)).toMatchObject({ ok: false, errors: { category: 'entry.tooLong' } })
    expect(buildRule({ ...emptyRule(orders), description: 'x'.repeat(121) }, orders)).toMatchObject({ ok: false, errors: { description: 'entry.tooLong' } })
  })
})

describe('filters', () => {
  it('offers the tests that make sense for a column type', () => {
    expect(opsFor(f('a', 'A', 'TEXT'))).toContain('contains')
    expect(opsFor(f('a', 'A', 'MONEY'))).toEqual(expect.arrayContaining(['gt', 'lte']))
    expect(opsFor(f('a', 'A', 'MONEY'))).not.toContain('contains')
    expect(opsFor(f('a', 'A', 'TICK'))).toEqual(['eq'])
    expect(opsFor(f('a', 'A', 'CHOICE'))).toEqual(expect.arrayContaining(['in', 'nin']))
  })

  it('reads a typed value for the column: a number for money, a list for "is one of"', () => {
    const money = f('m', 'M', 'MONEY')
    expect(filterValue(money, 'gt', '1,500.5')).toBe(1500.5)
    expect(filterValue(money, 'gt', 'abc')).toBeNull()
    expect(filterValue(f('c', 'C', 'CHOICE'), 'in', 'New, Done ,')).toEqual(['New', 'Done'])
    expect(filterValue(f('t', 'T', 'TICK'), 'eq', '', false)).toBe(false)
  })

  it('builds a filter, or nothing while the value is missing; empty/notempty need no value', () => {
    expect(buildFilter(f('o-st', 'Status', 'CHOICE'), 'eq', 'Done')).toEqual({ fieldId: 'o-st', op: 'eq', value: 'Done' })
    expect(buildFilter(f('o-st', 'Status', 'CHOICE'), 'eq', '  ')).toBeNull()
    expect(buildFilter(f('o-on', 'Date', 'DATE'), 'empty', '')).toEqual({ fieldId: 'o-on', op: 'empty' })
  })
})

describe('function rows', () => {
  it('lets a number column be summed and any column be counted', () => {
    expect(fnsFor(f('a', 'A', 'MONEY'))).toContain('sum')
    expect(fnsFor(f('a', 'A', 'TEXT'))).toEqual(['count', 'last', 'formula'])
  })

  it('sets and clears a cell, keeping a formula with its text', () => {
    let row = newFnRow(' Total ', 'fn1')
    row = setFnCell(row, 'o-total', 'sum')
    row = setFnCell(row, 'o-no', 'formula', '{Total} / 2')
    expect(row).toEqual({ id: 'fn1', label: 'Total', cells: { 'o-total': { fn: 'sum' }, 'o-no': { fn: 'formula', formula: '{Total} / 2' } } })
    expect(setFnCell(row, 'o-total', null).cells).toEqual({ 'o-no': { fn: 'formula', formula: '{Total} / 2' } })
  })

  it('asks for a label, a formula where one is chosen, and at most six rows', () => {
    expect(checkFnRows([newFnRow(' ', 'a')])).toBe('fn.labelInvalid')
    expect(checkFnRows([setFnCell(newFnRow('T', 'a'), 'x', 'formula', ' ')])).toBe('fn.formulaRequired')
    expect(checkFnRows(Array.from({ length: 7 }, (_, i) => newFnRow('T', `r${i}`)))).toBe('fn.tooMany')
    expect(checkFnRows([newFnRow('T', 'a')])).toBeNull()
  })
})
