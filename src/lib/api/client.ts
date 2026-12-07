import { Platform } from 'react-native'
import { API_URL, APP_VERSION } from '../config'
import {
  clearSession,
  hasAccessToken,
  readRefreshToken,
  setAccessToken,
  setEndedBecause,
  validAccessToken,
  writeRefreshToken,
} from '../auth/session'
import { logError } from '../errorlog'
import type { TokenPair } from './types'

// Every server error comes in one shape: { statusCode, code, message, requestId }. `code` is for the app,
// `message` for the person (in English, from the server), `requestId` for support.
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly requestId?: string,
    readonly body?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type Listener = (minVersion: string) => void
const updateListeners = new Set<Listener>()
/** called when the server answers 426: this version of the app is too old */
export function onUpdateRequired(listener: Listener): () => void {
  updateListeners.add(listener)
  return () => updateListeners.delete(listener)
}

const TIMEOUT_MS = 20_000

function headers(extra: Record<string, string> = {}, json = true): Record<string, string> {
  return {
    Accept: 'application/json',
    // a file upload sets its own Content-Type (with the boundary)
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    'X-Platform': Platform.OS,
    'X-App-Version': APP_VERSION,
    ...extra,
  }
}

interface SendInit {
  method: string
  /** the ETag of the copy we already hold: the server answers 304 when it has not changed */
  ifNoneMatch?: string
  body?: unknown
  form?: FormData
  token?: string | null
  idempotencyKey?: string
  timeoutMs?: number
}

async function send(path: string, init: SendInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? TIMEOUT_MS)
  try {
    const extra: Record<string, string> = {}
    if (init.token) extra.Authorization = `Bearer ${init.token}`
    if (init.idempotencyKey) extra['Idempotency-Key'] = init.idempotencyKey
    if (init.ifNoneMatch) extra['If-None-Match'] = init.ifNoneMatch
    return await fetch(`${API_URL}/v1${path}`, {
      method: init.method,
      headers: headers(extra, !init.form),
      body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
      signal: controller.signal,
    })
  } catch {
    throw new ApiError('No connection', 0, 'network')
  } finally {
    clearTimeout(timer)
  }
}

async function parse<T>(res: Response, remember?: (text: string) => void): Promise<T> {
  const text = await res.text()
  if (res.ok) remember?.(text)
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }
  if (res.ok) return body as T
  const b = (body ?? {}) as { code?: string; message?: string | string[]; requestId?: string; minAppVersion?: string }
  if (res.status === 426) updateListeners.forEach((l) => l(b.minAppVersion ?? ''))
  const message = Array.isArray(b.message) ? b.message.join(' ') : (b.message ?? 'Request failed')
  // only server faults are written to the problem log; a refusal (wrong input, no access) is the person's business
  if (res.status >= 500) void logError('api', `HTTP ${res.status} ${b.code ?? ''} ${message}`, b.requestId)
  throw new ApiError(message, res.status, b.code ?? `http_${res.status}`, b.requestId, body)
}

// One renewal at a time: several requests that find the access token expired wait for the same answer.
let refreshing: Promise<boolean> | null = null

/** Swaps the refresh token for a new pair. false = the session is over (or there is none). */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = await readRefreshToken()
      if (!refreshToken) return false
      try {
        const res = await send('/auth/refresh', { method: 'POST', body: { refreshToken } })
        const pair = await parse<Omit<TokenPair, 'user'>>(res)
        setAccessToken(pair.accessToken)
        await writeRefreshToken(pair.refreshToken)
        return true
      } catch (error) {
        // only a real "no" ends the session (the token is wrong, used or expired = 401, or the account is gone = 404);
        // a missing connection, a busy server (429), a timeout (408) or "update the app" (426) must not sign anyone out
        if (error instanceof ApiError && (error.status === 401 || error.status === 404) && error.code !== 'network') {
          if (error.code === 'account_disabled') setEndedBecause('account_disabled')
          await clearSession()
        }
        return false
      }
    })().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

async function accessToken(): Promise<string | null> {
  const good = validAccessToken()
  if (good) return good
  // a signed-in phone with an expired access token renews it; the browser's development login has no refresh token
  if (await refreshSession()) return validAccessToken(0)
  return hasAccessToken() ? validAccessToken(0) : null
}

export interface RequestOptions {
  auth?: boolean
  ifNoneMatch?: string
  /** a create sent twice with the same key is done once (see the offline queue) */
  idempotencyKey?: string
}

// Signs the request, and when the server does not accept the token renews it once and tries again.
async function authed(method: string, path: string, init: { body?: unknown; form?: FormData; timeoutMs?: number }, opts: RequestOptions = {}): Promise<Response> {
  const auth = opts.auth !== false
  const token = auth ? await accessToken() : null
  const base = { method, body: init.body, form: init.form, idempotencyKey: opts.idempotencyKey, ifNoneMatch: opts.ifNoneMatch, timeoutMs: init.timeoutMs }
  let res = await send(path, { ...base, token })
  if (res.status === 401 && auth) {
    if (await refreshSession()) res = await send(path, { ...base, token: validAccessToken(0) })
    else await clearSession()
  }
  return res
}

// The copies of GET answers we hold, with their ETags. A repeat of the same request asks "has it changed?" and the
// server answers 304 with no body when it has not: much less to download on a slow connection. In memory only, and
// emptied when the person signs out (see clearEtagCache).
const MAX_CACHED = 150
const etagCache = new Map<string, { etag: string; text: string }>()

export function clearEtagCache(): void {
  etagCache.clear()
}

async function request<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  if (method !== 'GET' || opts.auth === false) return parse<T>(await authed(method, path, { body }, opts))
  const held = etagCache.get(path)
  const res = await authed(method, path, {}, { ...opts, ifNoneMatch: held?.etag })
  if (res.status === 304 && held) return (held.text ? JSON.parse(held.text) : null) as T
  const etag = res.headers.get('etag')
  return parse<T>(res, (text) => {
    if (!etag) return
    etagCache.delete(path)
    etagCache.set(path, { etag, text })
    if (etagCache.size > MAX_CACHED) etagCache.delete(etagCache.keys().next().value as string)
  })
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('POST', path, body ?? {}, opts),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PATCH', path, body ?? {}, opts),
  delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body),
  /** the public parts of the API (no sign-in): meta */
  getPublic: <T>(path: string) => request<T>('GET', path, undefined, { auth: false }),
  /** a file upload (multipart); the longer time is for a photo on a slow connection */
  postForm: async <T>(path: string, form: FormData): Promise<T> => parse<T>(await authed('POST', path, { form, timeoutMs: 90_000 })),
  /** a file (a PDF, a CSV, a receipt) as bytes, signed like any other request */
  getBytes: async (path: string): Promise<{ bytes: ArrayBuffer; contentType: string }> => {
    const res = await authed('GET', path, { timeoutMs: 90_000 })
    if (!res.ok) await parse<unknown>(res)
    return { bytes: await res.arrayBuffer(), contentType: res.headers.get('content-type') ?? '' }
  },
}

/** the words a person should read for an error */
export function describeError(error: unknown, t: (key: string) => string): string {
  if (error instanceof ApiError) {
    if (error.code === 'network') return t('errors.network')
    // validation lists and the server's own sentences are already plain words
    if (error.status === 400 || error.status === 409 || error.status === 403) return error.message
    const known = `errors.${error.code}`
    const text = t(known)
    return text === known ? t('errors.generic') : text
  }
  return t('errors.generic')
}
