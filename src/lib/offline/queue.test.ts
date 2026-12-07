import { classifySendError, MAX_WAITING, OfflineQueue, type QueuedOp, type QueueStorage } from './queue'

function memoryStorage(initial: Record<string, string> = {}): QueueStorage & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: async (k) => data[k] ?? null,
    setItem: async (k, v) => {
      data[k] = v
    },
  }
}

const entry = (amount: number): QueuedOp => ({
  kind: 'entry.create',
  businessId: 'b1',
  body: { accountId: 'a1', date: '2026-10-26', type: 'EXPENSE', amount },
})
const err = (status: number, code = `http_${status}`, message = 'no') =>
  Object.assign(new Error(message), { status, code })

describe('classifySendError', () => {
  it('tells "no answer" from "try later" from "the server said no"', () => {
    expect(classifySendError(err(0, 'network'))).toBe('offline')
    expect(classifySendError(new TypeError('Network request failed'))).toBe('offline')
    expect(classifySendError(err(503))).toBe('later')
    expect(classifySendError(err(429))).toBe('later')
    expect(classifySendError(err(401))).toBe('later')
    expect(classifySendError(err(409, 'idempotency_in_progress'))).toBe('later')
    expect(classifySendError(err(400))).toBe('refused')
    expect(classifySendError(err(409, 'conflict'))).toBe('refused')
    expect(classifySendError(err(403))).toBe('refused')
  })
})

describe('OfflineQueue', () => {
  it('keeps what waits across a restart, in order, and gives each item its own key', async () => {
    const storage = memoryStorage()
    const first = new OfflineQueue(storage)
    await first.load()
    const a = await first.add(entry(10))
    const b = await first.add(entry(20))
    expect(a.id).not.toBe(b.id)

    const second = new OfflineQueue(storage)
    await second.load()
    expect(second.items().map((x) => (x.op as { body: { amount: number } }).body.amount)).toEqual([10, 20])
    expect(second.waitingCount()).toBe(2)
  })

  it('sends oldest first and removes each item once the server has it', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    const sentKeys: string[] = []
    const a = await queue.add(entry(1))
    const b = await queue.add(entry(2))
    const result = await queue.flush(async (_op, key) => void sentKeys.push(key))
    expect(result).toEqual({ sent: 2, failed: 0, stopped: false })
    expect(sentKeys).toEqual([a.id, b.id])
    expect(queue.items()).toEqual([])
  })

  it('stops at the first sign the connection is gone and keeps that item and everything after it', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    await queue.add(entry(1))
    await queue.add(entry(2))
    await queue.add(entry(3))
    let n = 0
    const result = await queue.flush(async () => {
      if (++n === 2) throw err(0, 'network')
    })
    expect(result).toEqual({ sent: 1, failed: 0, stopped: true })
    expect(queue.items().map((x) => (x.op as { body: { amount: number } }).body.amount)).toEqual([2, 3])
    expect(queue.items()[0].attempts).toBe(1)
    expect(queue.waitingCount()).toBe(2)
  })

  it('marks an item the server refused, keeps its words, and carries on with the rest', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    await queue.add(entry(1))
    await queue.add(entry(2))
    const result = await queue.flush(async (op) => {
      if ((op as { body: { amount: number } }).body.amount === 1)
        throw err(409, 'conflict', 'The books are closed before 1 Oct 2026.')
    })
    expect(result).toEqual({ sent: 1, failed: 1, stopped: false })
    const left = queue.items()
    expect(left).toHaveLength(1)
    expect(left[0]).toMatchObject({ status: 'failed', error: 'The books are closed before 1 Oct 2026.' })
    // a failed item is not sent again by the next run
    const again = jest.fn()
    await queue.flush(again)
    expect(again).not.toHaveBeenCalled()
  })

  it('names a refused row change as stale (someone else changed the row)', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    await queue.add({ kind: 'row.update', businessId: 'b1', tableId: 't1', rowId: 'r1', values: { x: 1 }, version: 3 })
    await queue.flush(async () => {
      throw err(409, 'conflict', 'This row was changed by someone else.')
    })
    expect(queue.items()[0]).toMatchObject({ status: 'failed', error: 'stale' })
  })

  it('lets a failed item be tried again', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    const item = await queue.add(entry(1))
    await queue.flush(async () => {
      throw err(400, 'http_400', 'bad')
    })
    expect(queue.failedCount()).toBe(1)
    await queue.retry(item.id)
    expect(queue.items()[0]).toMatchObject({ status: 'waiting' })
    expect(queue.items()[0].error).toBeUndefined()
    const result = await queue.flush(async () => undefined)
    expect(result.sent).toBe(1)
  })

  it('runs one flush at a time: a second call joins the first and nothing is sent twice', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    await queue.add(entry(1))
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const send = jest.fn(async () => gate)
    const one = queue.flush(send)
    const two = queue.flush(send)
    release()
    await Promise.all([one, two])
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('keeps the idempotency key the caller already used for a first attempt', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    await queue.add(entry(1), 'key-from-first-try')
    const keys: string[] = []
    await queue.flush(async (_op, key) => void keys.push(key))
    expect(keys).toEqual(['key-from-first-try'])
  })

  it('refuses more than it can hold, with a plain message', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    for (let i = 0; i < MAX_WAITING; i++) await queue.add(entry(1))
    await expect(queue.add(entry(1))).rejects.toMatchObject({ code: 'queue_full' })
  })

  it('starts empty when what was stored is damaged', async () => {
    const queue = new OfflineQueue(memoryStorage({ 'books-offline-queue': '{not json' }))
    await queue.load()
    expect(queue.items()).toEqual([])
  })

  it('tells listeners when the list changes', async () => {
    const queue = new OfflineQueue(memoryStorage())
    await queue.load()
    const listener = jest.fn()
    const off = queue.subscribe(listener)
    const item = await queue.add(entry(1))
    await queue.remove(item.id)
    expect(listener).toHaveBeenCalledTimes(2)
    off()
    await queue.add(entry(2))
    expect(listener).toHaveBeenCalledTimes(2)
  })
})

describe('OfflineQueue.claim', () => {
  it('keeps the items for the person who made them, also after a restart', async () => {
    const storage = memoryStorage()
    const first = new OfflineQueue(storage)
    await first.claim('u1')
    await first.add(entry(1))
    const again = new OfflineQueue(storage)
    expect(await again.claim('u1')).toBe(0)
    expect(again.items()).toHaveLength(1)
  })

  it('drops the items when someone else signs in on the same phone', async () => {
    const storage = memoryStorage()
    const first = new OfflineQueue(storage)
    await first.claim('u1')
    await first.add(entry(1))
    await first.add(entry(2))
    const other = new OfflineQueue(storage)
    expect(await other.claim('u2')).toBe(2)
    expect(other.items()).toEqual([])
    // and it stays gone
    const later = new OfflineQueue(storage)
    await later.load()
    expect(later.items()).toEqual([])
  })

  it('a queue nobody claimed yet is not dropped by the first person to sign in', async () => {
    const storage = memoryStorage()
    const first = new OfflineQueue(storage)
    await first.add(entry(1))
    expect(await new OfflineQueue(storage).claim('u1')).toBe(0)
  })
})

describe('newId', () => {
  it('gives a different id every time', () => {
    const { newId } = jest.requireActual('../uuid') as typeof import('../uuid')
    const ids = new Set(Array.from({ length: 50 }, () => newId()))
    expect(ids.size).toBe(50)
  })
})
