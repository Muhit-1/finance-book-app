import type { Business } from './api/types'
import { buildBusinessUpdate, businessFormFrom } from './business-form'

const original: Business = { id: 'b1', ownerId: 'u1', name: 'Linen Shop', currency: 'BDT', country: 'BD', address: 'Dhaka', contactEmail: null, website: null, bankAccountName: 'Shop', bankAccountNumber: '123', lockedBefore: null }

describe('buildBusinessUpdate', () => {
  it('sends only what changed', () => {
    const form = { ...businessFormFrom(original), name: ' Linen Shop Ltd ', website: 'shop.example.com' }
    expect(buildBusinessUpdate(form, original)).toEqual({ ok: true, changed: 2, body: { name: 'Linen Shop Ltd', website: 'shop.example.com' } })
  })

  it('sends nothing when nothing changed', () => {
    expect(buildBusinessUpdate(businessFormFrom(original), original)).toEqual({ ok: true, changed: 0, body: {} })
  })

  it('sends an emptied optional field as null so it is cleared', () => {
    const form = { ...businessFormFrom(original), address: '', bankAccountNumber: ' ', country: '' }
    expect(buildBusinessUpdate(form, original)).toEqual({ ok: true, changed: 3, body: { address: null, bankAccountNumber: null, country: null } })
  })

  it('upper-cases the country and refuses anything that is not two letters', () => {
    expect(buildBusinessUpdate({ ...businessFormFrom(original), country: 'in' }, original)).toMatchObject({ ok: true, body: { country: 'IN' } })
    expect(buildBusinessUpdate({ ...businessFormFrom(original), country: 'BAN' }, original)).toMatchObject({ ok: false, errors: { country: 'settings.countryInvalid' } })
  })

  it('names each wrong field', () => {
    const form = { ...businessFormFrom(original), name: ' ', contactEmail: 'nope', website: 'not a site', currency: 'GBP', bankBranch: 'x'.repeat(101) }
    expect(buildBusinessUpdate(form, original)).toEqual({
      ok: false,
      errors: { name: 'business.nameRequired', contactEmail: 'clients.emailInvalid', website: 'settings.websiteInvalid', currency: 'settings.currencyInvalid', bankBranch: 'entry.tooLong' },
    })
  })
})
