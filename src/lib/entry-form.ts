import type { Transaction } from './api/types'
import { initialBoxCount, isAmountType, previewAmount, type AmountType, type CalcCode } from './calc'
import { addDays, isIsoDay, parseAmount, todayIso } from './format'
import type { EntryBody } from './offline/queue'

// What the add/edit entry screen turns into. The server checks everything again (the lock date, the category, the
// date range, the amount), and for a calculated amount it works out the number itself: the app only sends the
// named boxes. These rules exist so a person is told what is wrong before anything is sent.

export const MAX_MEMO = 1000
export const MAX_COUNTERPARTY = 200
export const MAX_PROOF_URL = 2000
export const EARLIEST_DAY = '2000-01-01'

export interface EntryFormState {
  type: 'INCOME' | 'EXPENSE'
  amountType: AmountType
  /** the amount, for a fixed entry */
  amountText: string
  /** the named boxes, for a calculated one */
  boxes: string[]
  date: string
  categoryId: string | undefined
  accountId: string
  memo: string
  counterparty: string
  proofUrl: string
}

export type EntryErrorKey = 'amount' | 'date' | 'account' | 'memo' | 'counterparty' | 'proof'
/** `message` is a translation key, or a calc code (`calc.<code>`) for a problem in the boxes */
export type EntryErrors = Partial<Record<EntryErrorKey, string>>

export function emptyEntryForm(accountId: string, now: Date = new Date()): EntryFormState {
  return { type: 'EXPENSE', amountType: 'FIXED', amountText: '', boxes: [''], date: todayIso(now), categoryId: undefined, accountId, memo: '', counterparty: '', proofUrl: '' }
}

export function entryFormFromTransaction(tx: Transaction): EntryFormState {
  const type = isAmountType(tx.amountType) ? tx.amountType : 'FIXED'
  const calculated = type !== 'FIXED' && Array.isArray(tx.amountInputs)
  return {
    type: tx.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
    amountType: calculated ? type : 'FIXED',
    amountText: tx.amount ? String(tx.amount) : '',
    boxes: calculated ? (tx.amountInputs as number[]).map(String) : [''],
    date: tx.date.slice(0, 10),
    categoryId: tx.category?.id,
    accountId: tx.accountId,
    memo: tx.memo ?? '',
    counterparty: tx.counterparty ?? '',
    proofUrl: tx.proofUrl ?? '',
  }
}

/** The boxes a type starts with, keeping what was already typed. */
export function boxesFor(type: AmountType, current: string[]): string[] {
  const wanted = initialBoxCount(type)
  const next = current.slice(0, Math.max(wanted, current.length))
  while (next.length < wanted) next.push('')
  return type === 'FIXED' || type === 'SUM' || type === 'AVERAGE' ? next : next.slice(0, 2)
}

/** https only, no spaces, up to 2000 characters (the same rule as the server) */
export function isHttpsLink(value: string): boolean {
  if (value.length === 0 || value.length > MAX_PROOF_URL) return false
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === ''
  } catch {
    return false
  }
}

export type BuildResult = { ok: true; body: EntryBody; calculated: number | null } | { ok: false; errors: EntryErrors }

/**
 * Checks the form and builds what is sent. `editing`: a calculated entry turned back into a plain amount says so
 * explicitly, and text that was cleared is sent empty (on a new entry it is simply left out).
 */
export function buildEntryBody(form: EntryFormState, opts: { editing?: boolean; wasCalculated?: boolean; now?: Date } = {}): BuildResult {
  const errors: EntryErrors = {}
  const now = opts.now ?? new Date()

  if (!form.accountId) errors.account = 'entry.noAccount'

  let amount: number | undefined
  let amountInputs: number[] | undefined
  let calculated: number | null = null
  if (form.amountType === 'FIXED') {
    const parsed = parseAmount(form.amountText)
    if (parsed === null || parsed <= 0) errors.amount = 'entry.amountInvalid'
    else amount = parsed
  } else {
    const preview = previewAmount(form.amountType, form.boxes)
    if (preview.error) errors.amount = `calc.${preview.error satisfies CalcCode}`
    else {
      calculated = preview.amount
      amountInputs = form.boxes.map((box) => Number(box.replace(/,/g, '').trim()))
    }
  }

  if (!isIsoDay(form.date)) errors.date = 'entry.dateInvalid'
  else if (form.date < EARLIEST_DAY || form.date > addDays(todayIso(now), 1)) errors.date = 'entry.dateRange'

  const memo = form.memo.trim()
  const counterparty = form.counterparty.trim()
  if (memo.length > MAX_MEMO) errors.memo = 'entry.tooLong'
  if (counterparty.length > MAX_COUNTERPARTY) errors.counterparty = 'entry.tooLong'

  const proof = form.proofUrl.trim()
  if (proof && !isHttpsLink(proof)) errors.proof = 'entry.proofInvalid'

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const body: EntryBody = { accountId: form.accountId, date: form.date, type: form.type }
  if (form.amountType === 'FIXED') {
    body.amount = amount
    if (opts.editing && opts.wasCalculated) body.amountType = 'FIXED'
  } else {
    body.amountType = form.amountType
    body.amountInputs = amountInputs
  }
  if (opts.editing) {
    body.categoryId = form.categoryId ?? null
    body.memo = memo
    body.counterparty = counterparty
    body.proofUrl = proof || null
  } else {
    if (form.categoryId) body.categoryId = form.categoryId
    if (memo) body.memo = memo
    if (counterparty) body.counterparty = counterparty
    if (proof) body.proofUrl = proof
  }
  return { ok: true, body, calculated }
}
