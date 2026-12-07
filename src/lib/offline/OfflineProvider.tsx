import AsyncStorage from '@react-native-async-storage/async-storage'
import { useNetInfo } from '@react-native-community/netinfo'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { invalidateData } from '../api/invalidate'
import { useAuth } from '../auth/AuthContext'
import { newId } from '../uuid'
import { executeOp } from './execute'
import { classifySendError, OfflineQueue, type QueueItem, type QueuedOp } from './queue'

// one queue for the whole app, kept on the phone
export const offlineQueue = new OfflineQueue(AsyncStorage)

const RETRY_EVERY_MS = 30_000

interface OfflineValue {
  items: QueueItem[]
  waiting: number
  failed: number
  online: boolean
  sending: boolean
  /** Sends an entry or row change now; if there is no connection it waits on the phone and is sent later. */
  submit: (op: QueuedOp) => Promise<{ queued: boolean; result?: unknown }>
  flushNow: () => Promise<void>
  discard: (id: string) => Promise<void>
  retry: (id: string) => Promise<void>
}

const Ctx = createContext<OfflineValue | null>(null)

export function useOffline(): OfflineValue {
  const value = useContext(Ctx)
  if (!value) throw new Error('useOffline must be used inside OfflineProvider')
  return value
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { status, user } = useAuth()
  const { items, sending } = useSyncExternalStore(offlineQueue.subscribe, () => offlineQueue.state())
  const net = useNetInfo()
  // unknown counts as online: only a clear "not connected" switches the banner on
  const online = net.isConnected !== false && net.isInternetReachable !== false
  const signedIn = status === 'signedIn'

  useEffect(() => {
    void offlineQueue.load()
  }, [])

  // what is waiting belongs to whoever made it: another person signing in on this phone never sends it
  useEffect(() => {
    if (status === 'signedIn' && user?.id) void offlineQueue.claim(user.id)
  }, [status, user?.id])

  const flushNow = useCallback(async () => {
    if (!signedIn || offlineQueue.waitingCount() === 0) return
    const result = await offlineQueue.flush(executeOp)
    if (result.sent > 0 || result.failed > 0) invalidateData(queryClient)
  }, [queryClient, signedIn])

  // back online, back in the foreground, or a timer while something waits
  useEffect(() => {
    if (online) void flushNow()
  }, [online, flushNow])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void flushNow()
    })
    const timer = setInterval(() => void flushNow(), RETRY_EVERY_MS)
    return () => {
      sub.remove()
      clearInterval(timer)
    }
  }, [flushNow])

  // signing in with entries still waiting (or the queue loading late) sends them
  useEffect(() => {
    if (signedIn) void flushNow()
  }, [signedIn, flushNow])

  const submit = useCallback(
    async (op: QueuedOp) => {
      const id = newId()
      try {
        const result = await executeOp(op, id)
        invalidateData(queryClient)
        return { queued: false, result }
      } catch (error) {
        // only "no answer at all" waits; a refusal (the books are closed, a wrong amount) is shown to the person.
        // The same id is kept: if the server did save it before the answer got lost, sending it again is harmless.
        if (classifySendError(error) !== 'offline') throw error
        await offlineQueue.add(op, id)
        return { queued: true }
      }
    },
    [queryClient],
  )

  const value = useMemo<OfflineValue>(
    () => ({
      items,
      waiting: items.filter((x) => x.status === 'waiting').length,
      failed: items.filter((x) => x.status === 'failed').length,
      online,
      sending,
      submit,
      flushNow,
      discard: (id) => offlineQueue.remove(id),
      retry: async (id) => {
        await offlineQueue.retry(id)
        void flushNow()
      },
    }),
    [items, online, sending, submit, flushNow],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
