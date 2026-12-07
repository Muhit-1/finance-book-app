import type { Business } from './api/types'
import type { UpdateBusinessInput } from './api/settings'

// The business settings form. Same limits as the server (finance-books-api business/dto). An emptied optional field is
// sent as null so it clears what was stored; a field left alone is not sent at all.

export const CURRENCIES = ['BDT', 'USD', 'EUR', 'CNY'] as const

export interface BusinessFormState {
  name: string
  currency: string
  country: string
  address: string
  contactEmail: string
  website: string
  bankAccountName: string
  bankAccountNumber: string
  bankRoutingNumber: string
  bankSwiftCode: string
  bankBranch: string
  defaultTerms: string
}

export type BusinessFormErrors = Partial<Record<keyof BusinessFormState, string>>

const str = (v: string | null | undefined) => v ?? ''

export function businessFormFrom(b: Business): BusinessFormState {
  return {
    name: b.name,
    currency: b.currency,
    country: str(b.country),
    address: str(b.address),
    contactEmail: str(b.contactEmail),
    website: str(b.website),
    bankAccountName: str(b.bankAccountName),
    bankAccountNumber: str(b.bankAccountNumber),
    bankRoutingNumber: str(b.bankRoutingNumber),
    bankSwiftCode: str(b.bankSwiftCode),
    bankBranch: str(b.bankBranch),
    defaultTerms: str(b.defaultTerms),
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LIMITS: Partial<Record<keyof BusinessFormState, number>> = { address: 500, bankAccountName: 100, bankAccountNumber: 100, bankRoutingNumber: 100, bankSwiftCode: 100, bankBranch: 100, defaultTerms: 5000, website: 255, contactEmail: 254 }

/** `website`: a web address with or without https:// in front */
function looksLikeWebsite(v: string): boolean {
  return /^(https?:\/\/)?[^\s/$.?#][^\s]*\.[^\s]{2,}$/i.test(v)
}

export function buildBusinessUpdate(form: BusinessFormState, original: Business): { ok: true; body: UpdateBusinessInput; changed: number } | { ok: false; errors: BusinessFormErrors } {
  const errors: BusinessFormErrors = {}
  const name = form.name.trim()
  if (!name) errors.name = 'business.nameRequired'
  else if (name.length > 120) errors.name = 'entry.tooLong'
  if (!(CURRENCIES as readonly string[]).includes(form.currency)) errors.currency = 'settings.currencyInvalid'
  const country = form.country.trim().toUpperCase()
  if (country && !/^[A-Z]{2}$/.test(country)) errors.country = 'settings.countryInvalid'
  const email = form.contactEmail.trim()
  if (email && !EMAIL.test(email)) errors.contactEmail = 'clients.emailInvalid'
  const website = form.website.trim()
  if (website && !looksLikeWebsite(website)) errors.website = 'settings.websiteInvalid'
  for (const [key, max] of Object.entries(LIMITS) as [keyof BusinessFormState, number][]) {
    if (form[key].trim().length > max) errors[key] = 'entry.tooLong'
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const before = businessFormFrom(original)
  const body: Record<string, string | null> = {}
  const set = (key: keyof BusinessFormState, value: string) => {
    if (value !== before[key]) body[key] = value === '' && key !== 'name' && key !== 'currency' ? null : value
  }
  set('name', name)
  set('currency', form.currency)
  set('country', country)
  set('address', form.address.trim())
  set('contactEmail', email)
  set('website', website)
  set('bankAccountName', form.bankAccountName.trim())
  set('bankAccountNumber', form.bankAccountNumber.trim())
  set('bankRoutingNumber', form.bankRoutingNumber.trim())
  set('bankSwiftCode', form.bankSwiftCode.trim())
  set('bankBranch', form.bankBranch.trim())
  set('defaultTerms', form.defaultTerms.trim())
  return { ok: true, body: body as UpdateBusinessInput, changed: Object.keys(body).length }
}

/** The names of the countries a small business is likely to be in; any other two-letter code can be typed. */
export const COMMON_COUNTRIES = ['BD', 'IN', 'PK', 'LK', 'NP', 'AE', 'SA', 'MY', 'SG', 'GB', 'US', 'CA', 'AU', 'CN']
