import type { Invoice, InvoiceItem, InvoiceStatus, PostingConfig } from './api/types'
import type { InvoiceInput } from './api/invoices'
import { addDays, isIsoDay } from './format'

// Mirrors finance-books-api/src/invoice/invoice-status.ts and the web's lib/invoices.ts (the API is the one that
// enforces it); keep them in step. Used to offer sensible choices and to check a form before it is sent.

export const NEXT_STATUSES: Record<InvoiceStatus, InvoiceStatus[]> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['PAID', 'OVERDUE', 'CANCELLED'],
  OVERDUE: ['PAID', 'SENT', 'CANCELLED'],
  PAID: ['SENT'],
  CANCELLED: [],
}

export const INVOICE_STATUSES: InvoiceStatus[] = ['DRAFT', 'SENT', 'OVERDUE', 'PAID', 'CANCELLED']

/** the status now, then the ones it may move to */
export const statusChoices = (current: InvoiceStatus): InvoiceStatus[] => [current, ...NEXT_STATUSES[current]]

// Only a draft can still change; a sent invoice is what the customer holds.
export const isInvoiceEditable = (status: InvoiceStatus) => status === 'DRAFT'
export const isInvoiceDeletable = (status: InvoiceStatus) => status === 'DRAFT' || status === 'CANCELLED'

export const STATUS_TONE: Record<InvoiceStatus, 'good' | 'warn' | 'bad' | 'plain' | 'info'> = {
  PAID: 'good',
  SENT: 'info',
  OVERDUE: 'bad',
  DRAFT: 'plain',
  CANCELLED: 'plain',
}

/** whole cents, exactly as the server rounds an invoice line (finance-books-api invoice.service.ts round2) */
const round2 = (value: number) => Math.round(value * 100) / 100
const cents = (n: number) => Math.round(n * 100)

/** quantity × rate to the cent (shown while typing; the server works out the saved total again) */
export function itemAmount(quantity: number, rate: number): number {
  return round2(quantity * rate)
}

export function itemsTotal(items: { quantity: number; rate: number }[]): number {
  return round2(items.reduce((sum, item) => sum + itemAmount(item.quantity, item.rate), 0))
}

/** the invoices that are still to be paid, summed per currency of the business they belong to */
export function outstanding(invoices: Pick<Invoice, 'status' | 'total'>[]): number {
  return invoices.filter((i) => i.status === 'SENT' || i.status === 'OVERDUE').reduce((sum, i) => sum + cents(i.total), 0) / 100
}

// ---------- the form ----------

export interface ItemDraft {
  description: string
  quantity: string
  rate: string
}

export interface InvoiceFormState {
  clientId: string
  number: string
  issueDate: string
  dueDate: string
  terms: string
  items: ItemDraft[]
}

export const EMPTY_ITEM: ItemDraft = { description: '', quantity: '1', rate: '' }
export const DEFAULT_TERMS_DAYS = 30
export const MAX_ITEMS = 200

export function newInvoiceForm(today: string, number: string, terms: string): InvoiceFormState {
  return { clientId: '', number, issueDate: today, dueDate: addDays(today, DEFAULT_TERMS_DAYS), terms, items: [{ ...EMPTY_ITEM }] }
}

export function invoiceFormFrom(invoice: Invoice): InvoiceFormState {
  const items = invoice.items && invoice.items.length > 0 ? invoice.items : [{ description: '', quantity: 1, rate: 0 } as InvoiceItem]
  return {
    clientId: invoice.clientId,
    number: invoice.number,
    issueDate: invoice.issueDate.slice(0, 10),
    dueDate: invoice.dueDate.slice(0, 10),
    terms: invoice.terms,
    items: items.map((i) => ({ description: i.description, quantity: String(i.quantity), rate: i.rate ? String(i.rate) : '' })),
  }
}

export interface InvoiceFormErrors {
  clientId?: string
  number?: string
  issueDate?: string
  dueDate?: string
  terms?: string
  items?: string
  /** by position */
  item?: Record<number, { description?: string; quantity?: string; rate?: string }>
}

const number = (text: string): number => Number(text.replace(/,/g, '').trim())

export function buildInvoiceBody(form: InvoiceFormState): { ok: true; body: InvoiceInput } | { ok: false; errors: InvoiceFormErrors } {
  const errors: InvoiceFormErrors = {}
  if (!form.clientId) errors.clientId = 'invoices.clientRequired'
  const num = form.number.trim()
  if (num.length > 50) errors.number = 'entry.tooLong'
  if (!isIsoDay(form.issueDate)) errors.issueDate = 'entry.dateInvalid'
  if (!isIsoDay(form.dueDate)) errors.dueDate = 'entry.dateInvalid'
  else if (isIsoDay(form.issueDate) && form.dueDate < form.issueDate) errors.dueDate = 'invoices.dueBeforeIssue'
  const terms = form.terms.trim()
  if (!terms) errors.terms = 'invoices.termsRequired'
  else if (terms.length > 5000) errors.terms = 'entry.tooLong'
  if (form.items.length === 0 || form.items.length > MAX_ITEMS) errors.items = 'invoices.itemsRequired'

  const items: InvoiceInput['items'] = []
  form.items.forEach((draft, index) => {
    const problems: { description?: string; quantity?: string; rate?: string } = {}
    const description = draft.description.trim()
    const quantity = number(draft.quantity)
    const rate = number(draft.rate)
    if (!description) problems.description = 'invoices.descriptionRequired'
    else if (description.length > 1000) problems.description = 'entry.tooLong'
    if (!(quantity > 0) || !Number.isFinite(quantity) || quantity > 1_000_000) problems.quantity = 'invoices.quantityInvalid'
    if (!(rate > 0) || !Number.isFinite(rate) || rate > 9_999_999_999) problems.rate = 'invoices.rateInvalid'
    if (Object.keys(problems).length > 0) (errors.item ??= {})[index] = problems
    else items.push({ description, quantity, rate })
  })

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, body: { clientId: form.clientId, ...(num ? { number: num } : {}), issueDate: form.issueDate, dueDate: form.dueDate, terms, items } }
}

// ---------- "Posts to Cash book" for invoices ----------

// A draft invoice is not issued yet and a cancelled one is withdrawn.
export const POSTABLE_INVOICE_STATUSES: InvoiceStatus[] = ['SENT', 'OVERDUE', 'PAID']

export const DEFAULT_POSTING_CONFIG: PostingConfig = { invoices: { on: false, when: ['PAID'] } }

export interface PostingPreview {
  /** invoices that would post, of the invoices there are */
  posting: number
  of: number
  total: number
  /** would post but have nothing to post (a total of 0): the server refuses these */
  empty: number
}

export function previewInvoices(invoices: Pick<Invoice, 'status' | 'total'>[], when: InvoiceStatus[]): PostingPreview {
  const rows = invoices.filter((invoice) => when.includes(invoice.status))
  return { posting: rows.length, of: invoices.length, total: rows.reduce((sum, i) => sum + cents(i.total), 0) / 100, empty: rows.filter((i) => !(i.total > 0)).length }
}
