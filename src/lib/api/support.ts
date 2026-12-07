import { randomUUID } from 'expo-crypto'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { MyTicket, MyTicketDetail, Notice } from './types'
import type { TicketCategory } from '../support'

// The person's own help requests (/support). The server shows a person only their own, and never the staff notes.

export function useMyTickets() {
  return useQuery({ queryKey: ['support', 'mine'], queryFn: () => api.get<MyTicket[]>('/support/tickets') })
}

export function useMyTicket(id: string | undefined) {
  return useQuery({ queryKey: ['support', 'mine', id], queryFn: () => api.get<MyTicketDetail>(`/support/tickets/${id}`), enabled: Boolean(id) })
}

/** The dot on "Help and support": answers not read yet. Checked now and then, never in a hurry. */
export function useSupportUnread() {
  return useQuery({ queryKey: ['support', 'unread'], queryFn: () => api.get<{ count: number }>('/support/unread'), staleTime: 60_000 })
}

function useAfterChange() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: ['support'] })
}

export function useCreateTicket() {
  const done = useAfterChange()
  return useMutation({
    // one key per send: a retry after a lost connection never makes a second request
    mutationFn: (input: { subject: string; category: TicketCategory; message: string; requestId?: string }) =>
      api.post<MyTicket>('/support/tickets', input, { idempotencyKey: randomUUID() }),
    onSuccess: done,
  })
}

export function useReply(id: string) {
  const done = useAfterChange()
  return useMutation({ mutationFn: (body: string) => api.post(`/support/tickets/${id}/messages`, { body }, { idempotencyKey: randomUUID() }), onSuccess: done })
}

export function useCloseTicket(id: string) {
  const done = useAfterChange()
  return useMutation({ mutationFn: () => api.post(`/support/tickets/${id}/close`), onSuccess: done })
}

export function useRateTicket(id: string) {
  const done = useAfterChange()
  return useMutation({ mutationFn: (rating: number) => api.post(`/support/tickets/${id}/rating`, { rating }), onSuccess: done })
}

/** A banner and a maintenance message the admin panel can set, and the support address (public, no sign-in needed). */
export function useNotice() {
  return useQuery({ queryKey: ['notice'], queryFn: () => api.getPublic<Notice>('/meta'), staleTime: 5 * 60_000, retry: false })
}
