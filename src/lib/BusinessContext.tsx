import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { mergeBusinesses, type AppBusiness } from './access'
import { useBusinesses } from './api/hooks'
import { useSharedWithMe } from './api/sharing'
import { useAuth } from './auth/AuthContext'

// Which business the app is showing: the person's own, or one shared with them. Remembered between starts; if
// the remembered one is gone (deleted, access ended) the first one is used.
const KEY = 'current-business'

interface BusinessValue {
  business: AppBusiness | undefined
  businesses: AppBusiness[]
  isLoading: boolean
  select: (id: string) => void
}

const Ctx = createContext<BusinessValue | null>(null)

export function useBusiness(): BusinessValue {
  const value = useContext(Ctx)
  if (!value) throw new Error('useBusiness must be used inside BusinessProvider')
  return value
}

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const { data, isLoading } = useBusinesses()
  const { data: shared, isLoading: sharedLoading } = useSharedWithMe()
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((id) => setSelected(id))
      .catch(() => undefined)
  }, [])

  const businesses = useMemo(() => (status === 'signedIn' ? mergeBusinesses(data ?? [], shared ?? []) : []), [data, shared, status])
  const business = businesses.find((b) => b.id === selected) ?? businesses[0]

  const select = useCallback((id: string) => {
    setSelected(id)
    AsyncStorage.setItem(KEY, id).catch(() => undefined)
  }, [])

  const value = useMemo(() => ({ business, businesses, isLoading: status === 'signedIn' && (isLoading || sharedLoading), select }), [business, businesses, isLoading, sharedLoading, status, select])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
