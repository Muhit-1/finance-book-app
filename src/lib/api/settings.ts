import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { Business, DeviceSession } from './types'

export type UpdateBusinessInput = Partial<
  Pick<Business, 'name' | 'currency' | 'logoUrl' | 'address' | 'contactEmail' | 'website' | 'bankAccountName' | 'bankAccountNumber' | 'bankRoutingNumber' | 'bankSwiftCode' | 'bankBranch' | 'defaultTerms' | 'country'>
>

/** one business with all its fields (the list has the same fields; this one is the freshest) */
export function useBusinessDetail(businessId: string | undefined) {
  return useQuery({
    queryKey: ['businesses', businessId],
    queryFn: () => api.get<Business>(`/businesses/${businessId}`),
    enabled: Boolean(businessId),
  })
}

export function useUpdateBusiness(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateBusinessInput) => api.patch<Business>(`/businesses/${businessId}`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['businesses'] })
      void queryClient.invalidateQueries({ queryKey: ['home', businessId] })
    },
  })
}

export function useDeleteBusiness() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (businessId: string) => api.delete(`/businesses/${businessId}`),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

export function useSessions() {
  return useQuery({ queryKey: ['sessions'], queryFn: () => api.get<DeviceSession[]>('/auth/sessions') })
}

export function useEndSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  })
}

/** Locks the books before a day (null opens them again). Owner only. */
export function useSetPeriodLock(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (lockedBefore: string | null) => api.patch<{ lockedBefore: string | null }>(`/businesses/${businessId}/period-lock`, { lockedBefore }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['businesses'] })
      void queryClient.invalidateQueries({ queryKey: ['home', businessId] })
    },
  })
}

export function deleteMyAccount(confirmEmail: string) {
  return api.delete<{ deleted: boolean; businesses: number }>('/me', { confirmEmail })
}

export function exportMyData() {
  return api.get<unknown>('/me/export')
}
