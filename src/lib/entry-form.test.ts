import type { Transaction } from './api/types'
import { boxesFor, buildEntryBody, emptyEntryForm, entryFormFromTransaction, isHttpsLink } from './entry-form'

const NOW = new Date(2026, 9, 26, 12, 0, 0) // 26 Oct 2026

const form = (over: Partial<ReturnType<typeof emptyEntryForm>> = {}) => ({ ...emptyEntryForm('acc1', NOW), amountText: '1,234.5', ...over })

describe('buildEntryBody', () => {
  it('builds a plain new entry with only what was filled in', () => {
    const result = buildEntryBody(form({ memo: '  Rickshaw ', categoryId: 'c1' }), { now: NOW })
    expect(result).toEqual({ ok: true, calculated: null, body: { accountId: 'acc1', date: '2026-10-26', type: 'EXPENSE', amount: 1234.5, categoryId: 'c1', memo: 'Rickshaw' } })
  })

  it('names every problem at once, with the field it belongs to', () => {
    const result = buildEntryBody(form({ amountText: '12.345', date: '2026-02-30', proofUrl: 'http://x.example/p', accountId: '' }), { now: NOW })
    expect(result).toMatchObject({ ok: false, errors: { amount: 'entry.amountInvalid', date: 'entry.dateInvalid', proof: 'entry.proofInvalid', account: 'entry.noAccount' } })
  })

  it('refuses a day the server would refuse: before 2000, or more than a day ahead', () => {
    expect(buildEntryBody(form({ date: '1999-12-31' }), { now: NOW })).toMatchObject({ ok: false, errors: { date: 'entry.dateRange' } })
    expect(buildEntryBody(form({ date: '2026-10-27' }), { now: NOW }).ok).toBe(true)
    expect(buildEntryBody(form({ date: '2026-10-28' }), { now: NOW })).toMatchObject({ ok: false, errors: { date: 'entry.dateRange' } })
  })

  it('sends the named boxes of a calculated amount, never an amount of its own', () => {
    const result = buildEntryBody(form({ amountType: 'MULTIPLY', boxes: ['1,000', '5'], amountText: '1' }), { now: NOW })
    expect(result).toEqual({ ok: true, calculated: 5000, body: { accountId: 'acc1', date: '2026-10-26', type: 'EXPENSE', amountType: 'MULTIPLY', amountInputs: [1000, 5] } })
  })

  it('tells a calculation problem by its code, for the translated message', () => {
    expect(buildEntryBody(form({ amountType: 'SPLIT', boxes: ['100', '0'] }), { now: NOW })).toMatchObject({ ok: false, errors: { amount: 'calc.zero_people' } })
    expect(buildEntryBody(form({ amountType: 'SUM', boxes: ['5', ''] }), { now: NOW })).toMatchObject({ ok: false, errors: { amount: 'calc.fill_boxes' } })
  })

  it('on an edit, sends cleared text as empty and a cleared category as null', () => {
    const result = buildEntryBody(form({ memo: '', counterparty: '', categoryId: undefined, proofUrl: '' }), { editing: true, now: NOW })
    expect(result).toMatchObject({ ok: true, body: { memo: '', counterparty: '', categoryId: null, proofUrl: null } })
  })

  it('on an edit, says so when a calculated amount goes back to a typed one', () => {
    const back = buildEntryBody(form(), { editing: true, wasCalculated: true, now: NOW })
    expect(back).toMatchObject({ ok: true, body: { amount: 1234.5, amountType: 'FIXED' } })
    const same = buildEntryBody(form(), { editing: true, wasCalculated: false, now: NOW })
    expect(same.ok && same.body.amountType).toBeUndefined()
  })

  it('refuses text that is too long before the server has to', () => {
    expect(buildEntryBody(form({ memo: 'x'.repeat(1001) }), { now: NOW })).toMatchObject({ ok: false, errors: { memo: 'entry.tooLong' } })
    expect(buildEntryBody(form({ counterparty: 'x'.repeat(201) }), { now: NOW })).toMatchObject({ ok: false, errors: { counterparty: 'entry.tooLong' } })
  })
})

describe('entryFormFromTransaction', () => {
  const tx = (over: Partial<Transaction> = {}): Transaction => ({
    id: 't1', accountId: 'acc1', date: '2026-10-20T00:00:00.000Z', memo: 'Rent', counterparty: null, amount: 37500, type: 'EXPENSE', category: { id: 'c1', name: 'Rent' },
    amountType: 'RATE_MONTHS', amountInputs: [7500, 5], proofUrl: null, ...over,
  })

  it('opens a calculated entry with its boxes, and a plain one with its amount', () => {
    expect(entryFormFromTransaction(tx())).toMatchObject({ amountType: 'RATE_MONTHS', boxes: ['7500', '5'], date: '2026-10-20', categoryId: 'c1', memo: 'Rent', counterparty: '' })
    expect(entryFormFromTransaction(tx({ amountType: null, amountInputs: null }))).toMatchObject({ amountType: 'FIXED', amountText: '37500' })
  })

  it('shows money in as money in', () => {
    expect(entryFormFromTransaction(tx({ type: 'INCOME' })).type).toBe('INCOME')
  })
})

describe('boxesFor', () => {
  it('gives one box for a fixed amount, two for a pair, and keeps what was typed', () => {
    expect(boxesFor('FIXED', [''])).toEqual([''])
    expect(boxesFor('MULTIPLY', ['5'])).toEqual(['5', ''])
    expect(boxesFor('MULTIPLY', ['5', '6', '7'])).toEqual(['5', '6'])
    expect(boxesFor('SUM', ['1', '2', '3'])).toEqual(['1', '2', '3'])
  })
})

describe('isHttpsLink', () => {
  it('accepts a plain https address and nothing sneakier', () => {
    expect(isHttpsLink('https://pay.example.com/receipt/42')).toBe(true)
    for (const bad of ['http://a.example', 'javascript:alert(1)', 'https://u:p@a.example', 'https://a.example/has space', '', 'not a url']) expect(isHttpsLink(bad)).toBe(false)
  })
})
