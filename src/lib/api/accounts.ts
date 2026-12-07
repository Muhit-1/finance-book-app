import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { invalidateData } from './invalidate'
import type { Account } from './types'

// The cash books of a business (the API calls them accounts).

export const accountsQueryOptions = (businessId: string | undefined) => ({
  queryKey: ['accounts', businessId] as const,
  queryFn: () => api.get<Account[]>(`/businesses/${businessId}/accounts`),
})

export function useAccounts(businessId: string | undefined) {
  return useQuery({ ...accountsQueryOptions(businessId), enabled: Boolean(businessId) })
}

export function useCreateAccount(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.post<Account>(`/businesses/${businessId}/accounts`, { name }),
    onSuccess: () => invalidateData(queryClient),
  })
}

export function useRenameAccount(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => api.patch<Account>(`/businesses/${businessId}/accounts/${id}`, { name }),
    onSuccess: () => invalidateData(queryClient),
  })
}

export function useDeleteAccount(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/businesses/${businessId}/accounts/${id}`),
    onSuccess: () => invalidateData(queryClient),
  })
}
