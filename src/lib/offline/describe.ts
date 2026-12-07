import { computeAmount } from '../calc'
import type { QueueItem } from './queue'

/** What a waiting item is, in plain parts the screen puts into words. */
export interface ItemSummary {
  kind: 'entry.create' | 'entry.update' | 'row.create' | 'row.update'
  /** a Cash book entry's own words */
  memo: string
  type?: 'INCOME' | 'EXPENSE'
  /** the amount, for an entry (worked out here only to show it; the server works it out again) */
  amount?: number
  date?: string
}

export function summarize(item: QueueItem): ItemSummary {
  const op = item.op
  if (op.kind === 'entry.create' || op.kind === 'entry.update') {
    const body = op.body
    let amount = body.amount
    if (amount === undefined && body.amountType && body.amountInputs) {
      try {
        amount = computeAmount(body.amountType, body.amountInputs)
      } catch {
        amount = undefined
      }
    }
    return { kind: op.kind, memo: body.memo ?? body.counterparty ?? '', type: body.type, amount, date: body.date }
  }
  return { kind: op.kind, memo: '' }
}

/** The waiting new entries of one business, newest first, shaped like Cash book lines. */
export function waitingEntries(items: QueueItem[], businessId: string) {
  return items
    .filter((x) => x.status === 'waiting' && x.op.kind === 'entry.create' && x.op.businessId === businessId)
    .map((x) => {
      const s = summarize(x)
      const body = (x.op as { body: { counterparty?: string } }).body
      return {
        id: `waiting-${x.id}`,
        date: s.date ?? x.createdAt.slice(0, 10),
        memo: s.memo || null,
        counterparty: body.counterparty ?? null,
        amount: s.amount ?? 0,
        type: s.type ?? 'EXPENSE',
        category: null,
      }
    })
    .reverse()
}
