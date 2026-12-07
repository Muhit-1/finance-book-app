import { api } from '../api/client'
import type { QueuedOp } from './queue'

/** Sends one waiting item to the server. `key` is the item's Idempotency-Key. */
export async function executeOp(op: QueuedOp, key: string): Promise<unknown> {
  switch (op.kind) {
    case 'entry.create':
      return api.post(`/businesses/${op.businessId}/transactions`, op.body, { idempotencyKey: key })
    case 'entry.update':
      return api.patch(`/businesses/${op.businessId}/transactions/${op.id}`, op.body)
    case 'row.create':
      return api.post(
        `/businesses/${op.businessId}/tables/${op.tableId}/rows`,
        { values: op.values, ...(op.beforeRowId ? { beforeRowId: op.beforeRowId } : {}), ...(op.afterRowId ? { afterRowId: op.afterRowId } : {}) },
        { idempotencyKey: key },
      )
    case 'row.update':
      return api.patch(`/businesses/${op.businessId}/tables/${op.tableId}/rows/${op.rowId}`, {
        values: op.values,
        version: op.version,
      })
  }
}
