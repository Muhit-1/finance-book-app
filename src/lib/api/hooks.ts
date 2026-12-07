import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type {
  Business,
  Category,
  CategoryType,
  CombinedDashboard,
  Home,
  Transaction,
  TransactionPage,
} from './types'

// One hook per thing the screens show. Keys start with the business id so a switch never shows another
// business's numbers.

export function useBusinesses() {
  return useQuery({ queryKey: ['businesses'], queryFn: () => api.get<Business[]>('/businesses') })
}

export function useCreateBusiness() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; currency: string }) => api.post<Business>('/businesses', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['businesses'] }),
  })
}

export function useCombined() {
  return useQuery({ queryKey: ['combined'], queryFn: () => api.get<CombinedDashboard>('/dashboard') })
}

// the definitions are shared by the screens and by the background copy for offline use
export const homeQueryOptions = (businessId: string | undefined) => ({
  queryKey: ['home', businessId] as const,
  queryFn: () => api.get<Home>(`/businesses/${businessId}/home`),
})

export function useHome(businessId: string | undefined) {
  return useQuery({ ...homeQueryOptions(businessId), enabled: Boolean(businessId) })
}

export const categoriesQueryOptions = (businessId: string | undefined) => ({
  queryKey: ['categories', businessId] as const,
  queryFn: () => api.get<Category[]>(`/businesses/${businessId}/categories`),
})

export function useCategories(businessId: string | undefined) {
  return useQuery({ ...categoriesQueryOptions(businessId), enabled: Boolean(businessId), staleTime: 5 * 60_000 })
}

export interface CashbookFilter {
  q?: string
  type?: CategoryType
  accountId?: string
}

/** The definition of the Cash book list, shared by the screen and the background download. */
export function cashbookQueryOptions(businessId: string | undefined, filter: CashbookFilter) {
  return {
    queryKey: ['cashbook', businessId, filter] as const,
    initialPageParam: '',
    queryFn: ({ pageParam }: { pageParam: string }) => {
      const params = new URLSearchParams({ limit: '30' })
      if (pageParam) params.set('cursor', pageParam)
      if (filter.q?.trim()) params.set('q', filter.q.trim())
      if (filter.type) params.set('type', filter.type)
      if (filter.accountId) params.set('accountId', filter.accountId)
      return api.get<TransactionPage>(`/businesses/${businessId}/transactions/page?${params.toString()}`)
    },
    getNextPageParam: (last: TransactionPage) => last.nextCursor ?? undefined,
  }
}

export function useCashbook(businessId: string | undefined, filter: CashbookFilter) {
  return useInfiniteQuery({ ...cashbookQueryOptions(businessId, filter), enabled: Boolean(businessId) })
}

export interface NewEntry {
  accountId: string
  date: string
  type: CategoryType
  amount: number
  categoryId?: string
  memo?: string
  counterparty?: string
}

export function useCreateEntry(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (entry: NewEntry) => api.post<Transaction>(`/businesses/${businessId}/transactions`, entry),
    onSuccess: () => {
      // a new entry changes the balance, the month, the recent list and the Cash book
      for (const key of ['home', 'cashbook', 'combined']) queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
}
