import { useNetInfo } from '@react-native-community/netinfo'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'
import { AppState } from 'react-native'
import { canSeeBooks } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'
import { copyStore } from '@/lib/offline/copy-prefs'
import { netKind, runCopy } from '@/lib/offline/copy-runner'
import { useOffline } from '@/lib/offline/OfflineProvider'

const EVERY_MS = 60_000

// While the app is open and online: ask what changed (a few bytes) and fetch again only that, and keep the phone's
// copy of the books up to date: the first page of every table and of the Cash book always, and (unless switched off
// or waiting for Wi-Fi) every entry and every row, so everything opens with no connection. Runs when the app opens,
// when it comes to the front, when the connection returns, when the business changes, and once a minute.
export function SyncSetup() {
  const queryClient = useQueryClient()
  const { business } = useBusiness()
  const { online } = useOffline()
  const net = useNetInfo()
  const kind = netKind(net.type)
  const id = business?.id
  const books = business ? canSeeBooks(business.access) : false

  const run = useCallback(async () => {
    if (!id) return
    await copyStore.load()
    await runCopy(queryClient, { businessId: id, canSeeBooks: books, online, kind })
  }, [id, online, books, kind, queryClient])

  useEffect(() => {
    void run()
  }, [run])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run()
    })
    const timer = setInterval(() => void run(), EVERY_MS)
    return () => {
      sub.remove()
      clearInterval(timer)
    }
  }, [run])

  return null
}
