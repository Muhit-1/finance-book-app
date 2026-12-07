import { useQuery } from '@tanstack/react-query'
import { api } from './client'

// Find in all tables, the Cash book and the invoices of one business. The API wants two letters at least; the
// caller waits for a pause in typing. Only what the person may open comes back.
export interface SearchResult {
  q: string
  tables: { id: string; name: string; color: string | null; kind: 'LEDGER' | 'TABLE' }[]
  rows: { tableId: string; tableName: string; tableColor: string | null; rowId: string; number: number; title: string; field: string; value: string }[]
  entries: { id: string; accountId: string; date: string; memo: string | null; counterparty: string | null; amount: number; direction: 'IN' | 'OUT' }[]
  invoices: { id: string; number: string; client: string; total: number; status: string }[]
}

export function useBusinessSearch(businessId: string | undefined, q: string) {
  const text = q.trim()
  return useQuery({
    queryKey: ['search', businessId, text],
    queryFn: () => api.get<SearchResult>(`/businesses/${businessId}/search?q=${encodeURIComponent(text)}`),
    enabled: Boolean(businessId) && text.length >= 2,
    staleTime: 15_000,
  })
}
