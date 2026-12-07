import type { CreateAccessGrantInput } from './api/sharing'
import type { AccessPermission } from './api/types'

export const EXPIRY_CHOICES = [7, 30, 90, 365] as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The end of the day that is `days` from now, as the moment access stops (always in the future). */
export function expiresIn(days: number, now: Date = new Date()): string {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59, 59, 0)
  return end.toISOString()
}

export interface ShareDraft {
  email: string
  scope: 'BUSINESS' | 'TABLE'
  tableId: string
  permission: AccessPermission
  days: number
}

export type ShareErrors = Partial<Record<'email' | 'table' | 'days', string>>

export function buildGrant(draft: ShareDraft, now: Date = new Date()): { ok: true; body: CreateAccessGrantInput } | { ok: false; errors: ShareErrors } {
  const errors: ShareErrors = {}
  const email = draft.email.trim().toLowerCase()
  if (!EMAIL.test(email) || email.length > 254) errors.email = 'sharing.emailInvalid'
  if (draft.scope === 'TABLE' && !draft.tableId) errors.table = 'sharing.tableRequired'
  if (!(draft.days >= 1 && draft.days <= 365)) errors.days = 'sharing.daysInvalid'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const base = { granteeEmail: email, permission: draft.permission, expiresAt: expiresIn(draft.days, now) }
  return { ok: true, body: draft.scope === 'TABLE' ? { ...base, scope: 'TABLE', tableId: draft.tableId } : { ...base, scope: 'BUSINESS' } }
}
