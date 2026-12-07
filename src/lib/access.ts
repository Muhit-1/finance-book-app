import type { Business } from './api/types'
import type { SharedWithMeEntry } from './api/sharing'

// What a person may do in a business:
//  - owner: everything
//  - edit / view: the whole business was shared with them (Cash book, invoices, tables), to change or only to look at
//  - table: only one or more tables were shared; the Cash book, invoices, reports and settings are not theirs
// The server enforces all of it (every request is checked there); this only decides what the app offers.
export type Access = 'owner' | 'edit' | 'view' | 'table'

export interface AppBusiness extends Business {
  access: Access
}

export const isOwner = (a: Access) => a === 'owner'
/** may add and change Cash book entries and invoices */
export const canEditBooks = (a: Access) => a === 'owner' || a === 'edit'
/** may see the Cash book, invoices and reports */
export const canSeeBooks = (a: Access) => a !== 'table'

/** the owner's businesses, then the ones shared with the person (once each, at their widest access) */
export function mergeBusinesses(owned: Business[], shared: SharedWithMeEntry[]): AppBusiness[] {
  const out: AppBusiness[] = owned.map((b) => ({ ...b, access: 'owner' as const }))
  const known = new Set(owned.map((b) => b.id))
  const byBusiness = new Map<string, SharedWithMeEntry[]>()
  for (const entry of shared) {
    if (known.has(entry.business.id)) continue
    byBusiness.set(entry.business.id, [...(byBusiness.get(entry.business.id) ?? []), entry])
  }
  for (const entries of byBusiness.values()) {
    const whole = entries.filter((e) => e.tableId === null)
    const access: Access = whole.length === 0 ? 'table' : whole.some((e) => e.permission === 'EDIT') ? 'edit' : 'view'
    const { id, name, currency } = entries[0].business
    out.push({ id, ownerId: '', name, currency, lockedBefore: null, access })
  }
  return out
}
