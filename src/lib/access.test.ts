import type { Business } from './api/types'
import type { SharedWithMeEntry } from './api/sharing'
import { canEditBooks, canSeeBooks, isOwner, mergeBusinesses } from './access'

const mine = (id: string): Business => ({ id, ownerId: 'me', name: `Mine ${id}`, currency: 'BDT', lockedBefore: null })
const grant = (businessId: string, over: Partial<SharedWithMeEntry> = {}): SharedWithMeEntry => ({
  id: `g-${businessId}-${Math.random()}`,
  business: { id: businessId, name: `Shared ${businessId}`, currency: 'USD' },
  permission: 'VIEW',
  expiresAt: '2027-01-01T00:00:00.000Z',
  tableId: null,
  tableName: null,
  ...over,
})

describe('mergeBusinesses', () => {
  it('lists the owner’s businesses first, as owner', () => {
    const list = mergeBusinesses([mine('a'), mine('b')], [])
    expect(list.map((b) => [b.id, b.access])).toEqual([['a', 'owner'], ['b', 'owner']])
  })

  it('adds a whole business shared with the person, to look at or to change', () => {
    const list = mergeBusinesses([mine('a')], [grant('x'), grant('y', { permission: 'EDIT' })])
    expect(list.map((b) => [b.id, b.access, b.currency])).toEqual([['a', 'owner', 'BDT'], ['x', 'view', 'USD'], ['y', 'edit', 'USD']])
  })

  it('treats a business with only shared tables as table access', () => {
    const list = mergeBusinesses([], [grant('x', { tableId: 't1', tableName: 'Orders' }), grant('x', { tableId: 't2', tableName: 'Costs', permission: 'EDIT' })])
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: 'x', access: 'table' })
  })

  it('takes the widest access when a business is shared in several ways', () => {
    const list = mergeBusinesses([], [grant('x', { tableId: 't1', tableName: 'Orders' }), grant('x', { permission: 'VIEW' }), grant('x', { permission: 'EDIT' })])
    expect(list).toHaveLength(1)
    expect(list[0].access).toBe('edit')
  })

  it('never lists the person’s own business again as shared', () => {
    expect(mergeBusinesses([mine('a')], [grant('a')]).map((b) => b.access)).toEqual(['owner'])
  })
})

describe('what each access allows', () => {
  it('owner changes everything; a table guest sees no books', () => {
    expect(isOwner('owner')).toBe(true)
    expect(isOwner('edit')).toBe(false)
    expect(['owner', 'edit', 'view', 'table'].map((a) => canEditBooks(a as never))).toEqual([true, true, false, false])
    expect(['owner', 'edit', 'view', 'table'].map((a) => canSeeBooks(a as never))).toEqual([true, true, true, false])
  })
})
