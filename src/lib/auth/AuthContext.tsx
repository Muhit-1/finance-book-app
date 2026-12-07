import { useQueryClient } from '@tanstack/react-query'
import * as Device from 'expo-device'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, clearEtagCache, refreshSession } from '../api/client'
import type { TokenPair, User } from '../api/types'
import { clearSession, onSessionEnded, readRefreshToken, setAccessToken, writeRefreshToken } from './session'
import { disablePush } from '../push'
import { clearSharedFiles } from '../files'
import { cacheStorage, QUERY_CACHE_KEY } from '../offline/cache-storage'

type Status = 'loading' | 'signedOut' | 'signedIn'

interface AuthValue {
  status: Status
  user: User | null
  signIn: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(Ctx)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<User | null>(null)

  const finish = useCallback(
    async (loaded: User | null) => {
      setUser(loaded)
      setStatus(loaded ? 'signedIn' : 'signedOut')
      if (!loaded) {
        queryClient.clear()
        clearEtagCache()
        // nothing of the last person's books stays on the phone: the saved copy and the files left for sharing
        void cacheStorage.removeItem(QUERY_CACHE_KEY).catch(() => undefined)
        clearSharedFiles()
      }
    },
    [queryClient],
  )

  // On start: a stored refresh token renews the session and loads who is signed in.
  useEffect(() => {
    let alive = true
    void (async () => {
      let loaded: User | null = null
      if ((await readRefreshToken()) && (await refreshSession())) {
        try {
          loaded = await api.get<User>('/auth/me')
        } catch (error) {
          // no connection: stay signed in on what we have, so the cached screens open; the rest waits for the network
          if (error instanceof ApiError && error.code === 'network') loaded = { id: '', email: '', name: '' }
        }
      }
      if (alive) await finish(loaded)
    })()
    return () => {
      alive = false
    }
  }, [finish])

  // The server ended the session (refresh refused): back to the sign-in screen.
  useEffect(() => onSessionEnded(() => void finish(null)), [finish])

  // Both answer with the app's token pair: a short access token (kept in memory) and a refresh token (Secure Store).
  const startSession = useCallback(
    async (path: '/auth/mobile/login' | '/auth/mobile/register', body: Record<string, string>) => {
      const deviceName = [Device.manufacturer, Device.modelName].filter(Boolean).join(' ').slice(0, 80) || undefined
      const pair = await api.post<TokenPair>(path, { ...body, deviceName }, { auth: false })
      setAccessToken(pair.accessToken)
      await writeRefreshToken(pair.refreshToken)
      queryClient.clear()
      await finish(pair.user)
    },
    [finish, queryClient],
  )
  const signIn = useCallback((email: string, password: string) => startSession('/auth/mobile/login', { email, password }), [startSession])
  const register = useCallback((name: string, email: string, password: string) => startSession('/auth/mobile/register', { name, email, password }), [startSession])

  const signOut = useCallback(async () => {
    // this phone stops getting notifications for this account (needs the sign-in, so before it ends)
    await disablePush().catch(() => undefined)
    const refreshToken = await readRefreshToken()
    if (refreshToken) {
      // ends this phone's session on the server; if there is no connection it still ends here
      await api.post('/auth/logout', { refreshToken }, { auth: false }).catch(() => undefined)
    }
    await clearSession()
    await finish(null)
  }, [finish])

  const value = useMemo(() => ({ status, user, signIn, register, signOut }), [status, user, signIn, register, signOut])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
