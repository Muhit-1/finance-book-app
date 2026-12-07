import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { Business } from './types'

// The business list with what a card shows, templates for a new business, copying a business, and "I opened it".
// Mirrors the web (finance-books-web/src/lib/businesses.ts).

export type BusinessRole = 'OWNER' | 'EDIT' | 'VIEW' | 'TABLE'

export interface BusinessSummary {
  id: string
  name: string
  currency: string
  country: string | null
  role: BusinessRole
  canEdit: boolean
  // who owns it, for a shared business (null for your own)
  ownerName: string | null
  // the whole-business balance; null for someone who was given one table (they never see the Cash book)
  balance: number | null
  tables: { id: string; name: string; color: string | null; kind: 'LEDGER' | 'TABLE' }[]
  lastOpenedAt: string | null
  lastTableId: string | null
  createdAt: string
  sharedUntil: string | null
}

export interface BusinessTemplate {
  key: string
  name: string
  description: string
  tables: string[]
}

export function useBusinessSummaries() {
  return useQuery({ queryKey: ['business-summaries'], queryFn: () => api.get<BusinessSummary[]>('/businesses/summaries') })
}

export function useBusinessTemplates() {
  return useQuery({ queryKey: ['business-templates'], queryFn: () => api.get<BusinessTemplate[]>('/business-templates'), staleTime: 10 * 60_000 })
}

function useRefreshBusinessLists() {
  const queryClient = useQueryClient()
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: ['businesses'] }), queryClient.invalidateQueries({ queryKey: ['business-summaries'] }), queryClient.invalidateQueries({ queryKey: ['combined'] })])
}

/** A new business from a template ('blank' is the empty start). A template that fails leaves no half-made business behind. */
export function useCreateFromTemplate() {
  const refresh = useRefreshBusinessLists()
  return useMutation({
    mutationFn: (input: { key: string; name: string; currency: string; country?: string | null }) =>
      api.post<Business>(`/business-templates/${input.key}/businesses`, { name: input.name, currency: input.currency, ...(input.country ? { country: input.country } : {}) }),
    onSuccess: refresh,
  })
}

/** A copy of a business: its tables, columns, formulas, totals and rules, and with rows its rows (Cash book entries are never copied). */
export function useCopyBusiness() {
  const refresh = useRefreshBusinessLists()
  return useMutation({
    mutationFn: (input: { id: string; name: string; withRows: boolean }) => api.post<Business>(`/businesses/${input.id}/copy`, { name: input.name, withRows: input.withRows }),
    onSuccess: refresh,
  })
}

/** Tells the server this business (and table) was opened, so Home lists it first. Never worth an error on screen. */
export function markOpened(businessId: string, tableId?: string): Promise<void> {
  return api.post(`/businesses/${businessId}/opened`, tableId ? { tableId } : {}).then(
    () => undefined,
    () => undefined,
  )
}
