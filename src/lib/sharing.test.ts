import { buildGrant, expiresIn } from './sharing'

const NOW = new Date(2026, 9, 26, 15, 0, 0)

describe('expiresIn', () => {
  it('ends at the close of the day, always in the future', () => {
    const end = new Date(expiresIn(7, NOW))
    expect(end.getTime()).toBeGreaterThan(NOW.getTime())
    expect([end.getFullYear(), end.getMonth(), end.getDate(), end.getHours(), end.getMinutes()]).toEqual([2026, 10, 2, 23, 59])
  })
  it('crosses a year end', () => {
    expect(new Date(expiresIn(90, NOW)).getFullYear()).toBe(2027)
  })
})

describe('buildGrant', () => {
  const draft = { email: ' Partner@Example.com ', scope: 'BUSINESS' as const, tableId: '', permission: 'VIEW' as const, days: 30 }

  it('shares the whole business with a lower-cased email', () => {
    const result = buildGrant(draft, NOW)
    expect(result).toMatchObject({ ok: true, body: { granteeEmail: 'partner@example.com', permission: 'VIEW', scope: 'BUSINESS' } })
    expect(result.ok && 'tableId' in result.body).toBe(false)
  })

  it('shares one table with its id', () => {
    expect(buildGrant({ ...draft, scope: 'TABLE', tableId: 't1', permission: 'EDIT' }, NOW)).toMatchObject({ ok: true, body: { scope: 'TABLE', tableId: 't1', permission: 'EDIT' } })
  })

  it('needs a real email, a table when sharing one, and a sensible time', () => {
    expect(buildGrant({ ...draft, email: 'nope' }, NOW)).toEqual({ ok: false, errors: { email: 'sharing.emailInvalid' } })
    expect(buildGrant({ ...draft, scope: 'TABLE' }, NOW)).toEqual({ ok: false, errors: { table: 'sharing.tableRequired' } })
    expect(buildGrant({ ...draft, days: 0 }, NOW)).toEqual({ ok: false, errors: { days: 'sharing.daysInvalid' } })
  })
})
