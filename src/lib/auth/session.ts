import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

// The access token (15 minutes) lives only in memory. The refresh token is the long-lived secret: on a phone it
// goes into the Android Keystore through Secure Store; in the browser (development only) Secure Store does not
// exist, so it falls back to plain storage there.

const REFRESH_KEY = 'books.refreshToken'

export interface Tokens {
  accessToken: string
  // when the access token stops working, in ms since 1970
  expiresAt: number
}

let current: Tokens | null = null
const listeners = new Set<() => void>()

/** the `exp` of a JWT in ms (no signature check: only to know when to renew) */
export function tokenExpiry(jwt: string): number {
  try {
    const part = jwt.split('.')[1]
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const exp = (JSON.parse(json) as { exp?: number }).exp
    return typeof exp === 'number' ? exp * 1000 : 0
  } catch {
    return 0
  }
}

export function setAccessToken(accessToken: string) {
  current = { accessToken, expiresAt: tokenExpiry(accessToken) }
}

/** the access token if it is still good for at least `marginMs`, else null */
export function validAccessToken(marginMs = 30_000, now = Date.now()): string | null {
  return current && current.expiresAt - marginMs > now ? current.accessToken : null
}

export function hasAccessToken(): boolean {
  return current !== null
}

export async function readRefreshToken(): Promise<string | null> {
  try {
    return Platform.OS === 'web' ? await AsyncStorage.getItem(REFRESH_KEY) : await SecureStore.getItemAsync(REFRESH_KEY)
  } catch {
    return null
  }
}

export async function writeRefreshToken(token: string): Promise<void> {
  if (Platform.OS === 'web') await AsyncStorage.setItem(REFRESH_KEY, token)
  else await SecureStore.setItemAsync(REFRESH_KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK })
}

// Why the last session ended, when the server said (a deactivated account). Read once by the sign-in screen.
let endedBecause: string | null = null
export function setEndedBecause(code: string | null): void {
  endedBecause = code
}
export function takeEndedBecause(): string | null {
  const code = endedBecause
  endedBecause = null
  return code
}

export async function clearSession(): Promise<void> {
  current = null
  try {
    if (Platform.OS === 'web') await AsyncStorage.removeItem(REFRESH_KEY)
    else await SecureStore.deleteItemAsync(REFRESH_KEY)
  } catch {
    // nothing stored
  }
  listeners.forEach((l) => l())
}

/** called when the server says the session is over (the app goes back to the sign-in screen) */
export function onSessionEnded(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
