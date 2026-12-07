import AsyncStorage from '@react-native-async-storage/async-storage'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { api } from './api/client'

// Keeping the phone's copy of the books fresh without downloading everything again:
//  1. ask the server what changed since the last time (a few bytes), and fetch again only that;
//  (keeping the whole copy for offline use is `offline/copy.ts`).

export interface ChangesDigest {
  cursor: string
  first: boolean
  reset: boolean
  structure: boolean
  cashbook: boolean
  tables: { id: string; deleted: boolean }[]
  sharing: boolean
  lock: boolean
  untracked: string[]
}

/** The cached answers that are out of date after this digest. */
export function staleKeys(digest: ChangesDigest, businessId: string): QueryKey[] {
  if (digest.first) return []
  const all: QueryKey[] = [['home', businessId], ['cashbook', businessId], ['offline-entries', businessId], ['accounts', businessId], ['entries-all', businessId], ['statement', businessId], ['monthly', businessId], ['reports', businessId], ['tables', businessId], ['table-rows', businessId], ['table-summary', businessId], ['combined'], ['audit', businessId], ['trash', businessId], ['invoices', businessId], ['categories', businessId], ['clients', businessId], ['posting-config', businessId], ['access-grants', businessId], ['businesses'], ['shared-with-me']]
  if (digest.reset) return all
  const keys: QueryKey[] = []
  if (digest.structure) keys.push(['tables', businessId])
  if (digest.cashbook) keys.push(['home', businessId], ['cashbook', businessId], ['offline-entries', businessId], ['accounts', businessId], ['entries-all', businessId], ['statement', businessId], ['monthly', businessId], ['reports', businessId], ['combined'])
  for (const table of digest.tables) keys.push(['table-rows', businessId, table.id], ['table-summary', businessId, table.id])
  if (digest.tables.length > 0) keys.push(['audit', businessId], ['trash', businessId])
  if (digest.sharing) keys.push(['access-grants', businessId])
  if (digest.lock) keys.push(['businesses'], ['home', businessId])
  // the Trash and the activity list change with almost everything
  if (keys.length > 0) keys.push(['audit', businessId])
  return keys
}

const cursorKey = (businessId: string) => `sync-cursor:${businessId}`

/** Asks what changed and marks those answers out of date, so the screens fetch them again. Returns how many. */
export async function syncBusiness(queryClient: QueryClient, businessId: string): Promise<number> {
  const stored = await AsyncStorage.getItem(cursorKey(businessId)).catch(() => null)
  const digest = await api.get<ChangesDigest>(`/businesses/${businessId}/changes${stored ? `?since=${encodeURIComponent(stored)}` : ''}`)
  const keys = staleKeys(digest, businessId)
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  await AsyncStorage.setItem(cursorKey(businessId), digest.cursor).catch(() => undefined)
  return keys.length
}
