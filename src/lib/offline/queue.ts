import { newId } from '../uuid'

// Entries and rows added or changed while the phone has no connection wait here, on the phone, and are sent in
// the order they were made as soon as the connection is back. What may wait: a new Cash book entry, a change to
// one, a new table row and a change to one. Deleting something never waits, and neither does anything that
// touches the books' lock date: those need the server's answer now.
//
// Every waiting item has its own random id, sent as the Idempotency-Key. If the phone loses the connection just
// after the server saved an item, sending it again returns the first answer instead of making a second entry.

export interface EntryBody {
  accountId: string
  date: string
  type: 'INCOME' | 'EXPENSE'
  amount?: number
  categoryId?: string | null
  memo?: string
  counterparty?: string
  amountType?: string
  amountInputs?: number[]
  proofUrl?: string | null
}

export type QueuedOp =
  | { kind: 'entry.create'; businessId: string; body: EntryBody }
  | { kind: 'entry.update'; businessId: string; id: string; body: Partial<EntryBody> }
  | { kind: 'row.create'; businessId: string; tableId: string; values: Record<string, unknown>; beforeRowId?: string; afterRowId?: string }
  | {
      kind: 'row.update'
      businessId: string
      tableId: string
      rowId: string
      values: Record<string, unknown>
      version?: number
    }

export interface QueueItem {
  /** also the Idempotency-Key */
  id: string
  op: QueuedOp
  createdAt: string
  attempts: number
  status: 'waiting' | 'failed'
  /** the server's words, when the item was refused */
  error?: string
}

export interface QueueStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}

export type Sender = (op: QueuedOp, key: string) => Promise<unknown>

export interface FlushResult {
  sent: number
  failed: number
  /** the connection (or the server) was not there: the rest waits */
  stopped: boolean
}

export const MAX_WAITING = 200

export interface QueueState {
  items: QueueItem[]
  sending: boolean
}

interface ErrorLike {
  status?: number
  code?: string
  message?: string
}

/**
 * What a failed send means for the item:
 *  - offline: no answer at all; stop and keep everything
 *  - later: the server could not take it right now (busy, restarting, signed out for a moment); keep and stop
 *  - refused: the server looked at it and said no; the item is marked and the rest goes on
 */
export function classifySendError(error: unknown): 'offline' | 'later' | 'refused' {
  const e = (error ?? {}) as ErrorLike
  if (e.status === 0 || e.code === 'network') return 'offline'
  if (e.status === undefined) return 'offline'
  if (e.status >= 500 || e.status === 429 || e.status === 401 || e.code === 'idempotency_in_progress') return 'later'
  return 'refused'
}

const isStale = (op: QueuedOp, e: ErrorLike) => op.kind === 'row.update' && e.status === 409

export class OfflineQueue {
  private list: QueueItem[] = []
  // a copy that only changes when the list (or the sending flag) does, for screens that subscribe
  private view: QueueState = { items: [], sending: false }
  private sending = false
  private listeners = new Set<() => void>()
  private running: Promise<FlushResult> | null = null
  private loaded = false

  constructor(
    private readonly storage: QueueStorage,
    private readonly key = 'books-offline-queue',
  ) {}

  /** reads what an earlier run left behind */
  async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    try {
      const raw = await this.storage.getItem(this.key)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) {
        this.list = parsed.filter(
          (x): x is QueueItem => Boolean(x) && typeof (x as QueueItem).id === 'string' && Boolean((x as QueueItem).op),
        )
      }
    } catch {
      this.list = []
    }
    this.notify()
  }

  /**
   * Ties the waiting items to the person who made them. When someone else signs in on this phone the old person's
   * items are dropped, never sent under another account. Returns how many were dropped.
   */
  async claim(userId: string): Promise<number> {
    await this.load()
    let owner: string | null = null
    try {
      owner = await this.storage.getItem(`${this.key}-owner`)
    } catch {
      owner = null
    }
    let dropped = 0
    if (owner !== null && owner !== userId) {
      dropped = this.list.length
      this.list = []
      await this.save()
      this.notify()
    }
    try {
      await this.storage.setItem(`${this.key}-owner`, userId)
    } catch {
      // the next sign-in simply claims again
    }
    return dropped
  }

  items(): QueueItem[] {
    return this.list.map((x) => ({ ...x }))
  }

  /** the items and whether a send is running: the same object until something changes (for useSyncExternalStore) */
  state(): QueueState {
    return this.view
  }

  waitingCount(): number {
    return this.list.filter((x) => x.status === 'waiting').length
  }

  failedCount(): number {
    return this.list.filter((x) => x.status === 'failed').length
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify() {
    this.view = { items: this.items(), sending: this.sending }
    this.listeners.forEach((l) => l())
  }

  private async save() {
    try {
      await this.storage.setItem(this.key, JSON.stringify(this.list))
    } catch {
      // the queue still works for this run; it is lost only if the app is closed before the connection returns
    }
  }

  /** puts an item at the end. `id` lets a caller that already tried once keep the same Idempotency-Key. */
  async add(op: QueuedOp, id: string = newId()): Promise<QueueItem> {
    if (this.list.length >= MAX_WAITING) {
      throw Object.assign(new Error('Too many entries are waiting to be sent. Connect to the internet first.'), {
        code: 'queue_full',
      })
    }
    const item: QueueItem = { id, op, createdAt: new Date().toISOString(), attempts: 0, status: 'waiting' }
    this.list.push(item)
    await this.save()
    this.notify()
    return { ...item }
  }

  async remove(id: string): Promise<void> {
    this.list = this.list.filter((x) => x.id !== id)
    await this.save()
    this.notify()
  }

  /** a refused item goes back to waiting (for example after the person fixed what the server complained about) */
  async retry(id: string): Promise<void> {
    const item = this.list.find((x) => x.id === id)
    if (!item) return
    item.status = 'waiting'
    item.error = undefined
    await this.save()
    this.notify()
  }

  /** Sends the waiting items one by one, oldest first. Only one run at a time; a second call joins the first. */
  flush(send: Sender): Promise<FlushResult> {
    if (!this.running) {
      this.sending = true
      this.notify()
      this.running = this.run(send).finally(() => {
        this.running = null
        this.sending = false
        this.notify()
      })
    }
    return this.running
  }

  private async run(send: Sender): Promise<FlushResult> {
    const result: FlushResult = { sent: 0, failed: 0, stopped: false }
    for (const item of this.list.filter((x) => x.status === 'waiting')) {
      try {
        await send(item.op, item.id)
        this.list = this.list.filter((x) => x.id !== item.id)
        result.sent++
      } catch (error) {
        const kind = classifySendError(error)
        item.attempts++
        if (kind === 'refused') {
          item.status = 'failed'
          item.error = isStale(item.op, error as ErrorLike) ? 'stale' : ((error as ErrorLike).message ?? 'Refused')
          result.failed++
        } else {
          result.stopped = true
          await this.save()
          this.notify()
          return result
        }
      }
      await this.save()
      this.notify()
    }
    return result
  }
}
