import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { invalidateData } from './invalidate'
import type { Client, Invoice, InvoiceStatus, PostingConfig, PostingSaveResult } from './types'

export const invoicesQueryOptions = (businessId: string | undefined) => ({
  queryKey: ['invoices', businessId] as const,
  queryFn: () => api.get<Invoice[]>(`/businesses/${businessId}/invoices`),
})

export function useInvoices(businessId: string | undefined) {
  return useQuery({ ...invoicesQueryOptions(businessId), enabled: Boolean(businessId) })
}

export function useInvoice(businessId: string | undefined, invoiceId: string | undefined) {
  return useQuery({
    queryKey: ['invoices', businessId, invoiceId],
    queryFn: () => api.get<Invoice>(`/businesses/${businessId}/invoices/${invoiceId}`),
    enabled: Boolean(businessId) && Boolean(invoiceId),
  })
}

export interface InvoiceItemInput {
  description: string
  quantity: number
  rate: number
}

export interface InvoiceInput {
  clientId: string
  number?: string
  issueDate: string
  terms: string
  dueDate: string
  items: InvoiceItemInput[]
}

export function useNextInvoiceNumber(businessId: string | undefined) {
  return useQuery({
    queryKey: ['invoices', businessId, 'next-number'],
    queryFn: () => api.get<{ number: string }>(`/businesses/${businessId}/invoices/next-number`),
    enabled: Boolean(businessId),
  })
}

// a sent or paid invoice can own a Cash book entry, so the Cash book and the reports change with it
function useRefresh() {
  const queryClient = useQueryClient()
  return () => invalidateData(queryClient)
}

export function useCreateInvoice(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: InvoiceInput) => api.post<Invoice>(`/businesses/${businessId}/invoices`, input),
    onSuccess: refresh,
  })
}

export function useUpdateInvoice(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<InvoiceInput> & { id: string }) => api.patch<Invoice>(`/businesses/${businessId}/invoices/${id}`, input),
    onSuccess: refresh,
  })
}

export function useUpdateInvoiceStatus(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: InvoiceStatus }) => api.patch<Invoice>(`/businesses/${businessId}/invoices/${id}/status`, { status }),
    onSuccess: refresh,
  })
}

export function useDeleteInvoice(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/businesses/${businessId}/invoices/${id}`),
    onSuccess: () => {
      // the deleted invoice's own page is still open for a moment: only the list is refreshed
      void queryClient.invalidateQueries({ queryKey: ['invoices', businessId], exact: true })
      invalidateData(queryClient)
    },
  })
}

// ---------- clients (the bill-to parties) ----------

export interface ClientInput {
  name: string
  address: string
  email?: string
}

export const clientsQueryOptions = (businessId: string | undefined) => ({
  queryKey: ['clients', businessId] as const,
  queryFn: () => api.get<Client[]>(`/businesses/${businessId}/clients`),
})

export function useClients(businessId: string | undefined) {
  return useQuery({ ...clientsQueryOptions(businessId), enabled: Boolean(businessId) })
}

export function useCreateClient(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ClientInput) => api.post<Client>(`/businesses/${businessId}/clients`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clients', businessId] }),
  })
}

export function useDeleteClient(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/businesses/${businessId}/clients/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clients', businessId] }),
  })
}

// ---------- "Posts to Cash book" for invoices ----------

export function usePostingConfig(businessId: string | undefined) {
  return useQuery({
    queryKey: ['posting-config', businessId],
    queryFn: () => api.get<PostingConfig>(`/businesses/${businessId}/posting-config`),
    enabled: Boolean(businessId),
  })
}

export function useSavePostingConfig(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (config: PostingConfig) => api.patch<PostingSaveResult>(`/businesses/${businessId}/posting-config`, config),
    onSuccess: (result) => {
      queryClient.setQueryData(['posting-config', businessId], result.config)
      invalidateData(queryClient)
    },
  })
}
