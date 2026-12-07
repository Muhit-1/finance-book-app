import type { Invoice } from './api/types'
import { buildInvoiceBody, invoiceFormFrom, isInvoiceDeletable, isInvoiceEditable, itemAmount, itemsTotal, newInvoiceForm, NEXT_STATUSES, outstanding, previewInvoices, statusChoices } from './invoices'

const good = () => ({ ...newInvoiceForm('2026-10-26', '', 'Due within 30 days'), clientId: 'c1', items: [{ description: ' Design work ', quantity: '2', rate: '1,500.50' }] })

describe('status rules (the same as the server)', () => {
  it('offers the current status first, then what it can move to', () => {
    expect(statusChoices('DRAFT')).toEqual(['DRAFT', 'SENT', 'CANCELLED'])
    expect(statusChoices('PAID')).toEqual(['PAID', 'SENT'])
    expect(statusChoices('CANCELLED')).toEqual(['CANCELLED'])
  })
  it('cancelled is final; only a draft can be edited; only a draft or cancelled one can be deleted', () => {
    expect(NEXT_STATUSES.CANCELLED).toEqual([])
    expect(['DRAFT', 'SENT', 'OVERDUE', 'PAID', 'CANCELLED'].map((s) => isInvoiceEditable(s as never))).toEqual([true, false, false, false, false])
    expect(['DRAFT', 'SENT', 'OVERDUE', 'PAID', 'CANCELLED'].map((s) => isInvoiceDeletable(s as never))).toEqual([true, false, false, false, true])
  })
})

describe('money on an invoice', () => {
  it('adds in whole cents, without float drift', () => {
    expect(itemAmount(3, 0.1)).toBe(0.3)
    expect(itemsTotal([{ quantity: 1, rate: 0.1 }, { quantity: 1, rate: 0.2 }])).toBe(0.3)
    // the same rounding as the server's, so the preview shows what will be saved
    expect(itemsTotal([{ quantity: 2.5, rate: 3.33 }])).toBe(8.32)
    expect(itemsTotal([{ quantity: 3, rate: 19.99 }, { quantity: 1, rate: 0.01 }])).toBe(59.98)
  })
  it('counts what is still to be paid: sent and overdue only', () => {
    expect(outstanding([{ status: 'SENT', total: 100.1 }, { status: 'OVERDUE', total: 200.2 }, { status: 'PAID', total: 999 }, { status: 'DRAFT', total: 5 }])).toBe(300.3)
  })
})

describe('buildInvoiceBody', () => {
  it('builds what the server takes, trimming text and leaving the number to the server when empty', () => {
    expect(buildInvoiceBody(good())).toEqual({
      ok: true,
      body: { clientId: 'c1', issueDate: '2026-10-26', dueDate: '2026-11-25', terms: 'Due within 30 days', items: [{ description: 'Design work', quantity: 2, rate: 1500.5 }] },
    })
    const withNumber = buildInvoiceBody({ ...good(), number: ' 20260042 ' })
    expect(withNumber.ok && withNumber.body.number).toBe('20260042')
  })

  it('says what is wrong with each field and each line', () => {
    const result = buildInvoiceBody({ ...good(), clientId: '', dueDate: '2026-10-01', terms: ' ', items: [{ description: '', quantity: '0', rate: 'abc' }] })
    expect(result).toMatchObject({
      ok: false,
      errors: { clientId: 'invoices.clientRequired', dueDate: 'invoices.dueBeforeIssue', terms: 'invoices.termsRequired', item: { 0: { description: 'invoices.descriptionRequired', quantity: 'invoices.quantityInvalid', rate: 'invoices.rateInvalid' } } },
    })
  })

  it('refuses a quantity or rate above what the server takes', () => {
    expect(buildInvoiceBody({ ...good(), items: [{ description: 'x', quantity: '1000001', rate: '1' }] })).toMatchObject({ ok: false, errors: { item: { 0: { quantity: 'invoices.quantityInvalid' } } } })
    expect(buildInvoiceBody({ ...good(), items: [{ description: 'x', quantity: '1', rate: '10000000000' }] })).toMatchObject({ ok: false, errors: { item: { 0: { rate: 'invoices.rateInvalid' } } } })
  })
})

describe('invoiceFormFrom', () => {
  it('opens a saved invoice for editing', () => {
    const invoice = { id: 'i1', businessId: 'b1', clientId: 'c1', number: '7', issueDate: '2026-10-01T00:00:00.000Z', dueDate: '2026-10-31T00:00:00.000Z', terms: 'Net 30', subTotal: 10, total: 10, status: 'DRAFT', paidAt: null, client: { id: 'c1', name: 'A', address: 'x', email: null }, items: [{ description: 'Work', quantity: 2, rate: 5 }] } as Invoice
    expect(invoiceFormFrom(invoice)).toEqual({ clientId: 'c1', number: '7', issueDate: '2026-10-01', dueDate: '2026-10-31', terms: 'Net 30', items: [{ description: 'Work', quantity: '2', rate: '5' }] })
  })
})

describe('previewInvoices', () => {
  it('counts what would post and what it adds up to, and spots the ones with nothing to post', () => {
    const list = [{ status: 'PAID', total: 100 }, { status: 'PAID', total: 0 }, { status: 'SENT', total: 50 }, { status: 'DRAFT', total: 10 }] as Pick<Invoice, 'status' | 'total'>[]
    expect(previewInvoices(list, ['PAID'])).toEqual({ posting: 2, of: 4, total: 100, empty: 1 })
    expect(previewInvoices(list, ['PAID', 'SENT'])).toEqual({ posting: 3, of: 4, total: 150, empty: 1 })
  })
})
