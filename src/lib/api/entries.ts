import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { invalidateData } from './invalidate'
import { findCachedEntry } from '../offline/copy'
import type { Transaction } from './types'

export function useEntry(businessId: string | undefined, id: string | undefined) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['entry', businessId, id],
    queryFn: () => api.get<Transaction>(`/businesses/${businessId}/transactions/${id}`),
    enabled: Boolean(businessId) && Boolean(id),
    // an entry the phone already holds opens at once, and with no connection; it is still asked for when online
    initialData: () => findCachedEntry(queryClient, businessId, id),
    initialDataUpdatedAt: 0,
  })
}

/** The plain delete (the screen wraps it in "Undo"). */
export function useDeleteEntry(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/businesses/${businessId}/transactions/${id}`),
    onSuccess: () => invalidateData(queryClient),
  })
}

/** A file the person picked: where it is on the phone, what to call it and what it is. */
export interface PickedFile {
  uri: string
  name: string
  type: string
}

function formWith(file: PickedFile): FormData {
  const form = new FormData()
  // React Native reads { uri, name, type } as a file part
  form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob)
  return form
}

export function useUploadReceipt(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ entryId, file }: { entryId: string; file: PickedFile }) => api.postForm<Transaction>(`/businesses/${businessId}/transactions/${entryId}/receipt`, formWith(file)),
    onSuccess: () => invalidateData(queryClient),
  })
}

export interface InvoiceScanResult {
  amount: number | null
  date: string | null
  counterparty: string | null
}

/** Reads the amount, date and name off a photo or PDF of an invoice, to prefill the entry. */
export function scanInvoice(businessId: string, accountId: string, file: PickedFile) {
  return api.postForm<InvoiceScanResult>(`/businesses/${businessId}/accounts/${accountId}/scan`, formWith(file))
}

// ---------- paste and import ----------

/** Every entry of a cash book (the import screen needs them all to tell which rows are already there). */
export function useAllEntries(businessId: string | undefined, accountId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['entries-all', businessId, accountId],
    queryFn: () => api.get<Transaction[]>(`/businesses/${businessId}/transactions?accountId=${accountId}`),
    enabled: Boolean(businessId) && Boolean(accountId) && enabled,
    gcTime: 0,
  })
}

export interface BulkResult {
  importBatchId: string
  created: number
  totalIn: number
  totalOut: number
}

/** Many entries at once, all or nothing. */
export function bulkCreateEntries(businessId: string, accountId: string, rows: unknown[]) {
  return api.post<BulkResult>(`/businesses/${businessId}/accounts/${accountId}/transactions/bulk`, { rows })
}

/** Takes back the entries of one paste or import. */
export function undoEntryBatch(businessId: string, accountId: string, importBatchId: string) {
  return api.delete<{ deleted: number }>(`/businesses/${businessId}/accounts/${accountId}/transactions/batch/${importBatchId}`)
}
