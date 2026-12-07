import { api, ApiError, clearEtagCache, describeError, onUpdateRequired, refreshSession } from './client'

// The session store is replaced by a small in-memory one so the refresh flow can be followed step by step.
const store = { access: null as string | null, refresh: null as string | null, ended: 0 }
jest.mock('../auth/session', () => ({
  validAccessToken: () => store.access,
  hasAccessToken: () => store.access !== null,
  setAccessToken: (t: string) => void (store.access = t),
  readRefreshToken: async () => store.refresh,
  writeRefreshToken: async (t: string) => void (store.refresh = t),
  clearSession: async () => {
    store.access = null
    store.refresh = null
    store.ended++
  },
}))

type Reply = { status: number; body?: unknown; etag?: string }
const calls: { url: string; auth: string | null; body: unknown }[] = []
let replies: Reply[] = []

function fakeFetch() {
  global.fetch = jest.fn(async (url: string, init: { headers: Record<string, string>; body?: unknown }) => {
    calls.push({ url, auth: init.headers.Authorization ?? null, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined })
    const r = replies.shift() ?? { status: 500 }
    return { ok: r.status < 300, status: r.status, headers: { get: (k: string) => (k.toLowerCase() === 'etag' ? (r.etag ?? null) : null) }, text: async () => (r.body === undefined ? '' : JSON.stringify(r.body)) }
  }) as unknown as typeof fetch
}

beforeEach(() => {
  store.access = null
  store.refresh = null
  store.ended = 0
  calls.length = 0
  replies = []
  fakeFetch()
})

describe('repeat reads', () => {
  const sent = (n: number) => (global.fetch as jest.Mock).mock.calls[n][1].headers as Record<string, string>

  beforeEach(() => clearEtagCache())

  it('ask whether the copy they hold has changed, and reuse it on 304', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: { balance: 5 }, etag: 'W/"a1"' }, { status: 304 }]
    expect(await api.get('/businesses/b1/home')).toEqual({ balance: 5 })
    expect(sent(0)['If-None-Match']).toBeUndefined()
    expect(await api.get('/businesses/b1/home')).toEqual({ balance: 5 })
    expect(sent(1)['If-None-Match']).toBe('W/"a1"')
  })

  it('take the new answer when it has changed, and ask with the new tag next time', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: { balance: 5 }, etag: 'W/"a1"' }, { status: 200, body: { balance: 9 }, etag: 'W/"a2"' }, { status: 304 }]
    await api.get('/businesses/b1/home')
    expect(await api.get('/businesses/b1/home')).toEqual({ balance: 9 })
    expect(await api.get('/businesses/b1/home')).toEqual({ balance: 9 })
    expect(sent(2)['If-None-Match']).toBe('W/"a2"')
  })

  it('keep one copy per request, and forget them all when asked (sign-out)', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: { a: 1 }, etag: 'W/"x"' }, { status: 200, body: { b: 2 }, etag: 'W/"y"' }, { status: 200, body: { a: 1 }, etag: 'W/"x"' }]
    await api.get('/one')
    await api.get('/two')
    clearEtagCache()
    await api.get('/one')
    expect(sent(2)['If-None-Match']).toBeUndefined()
  })

  it('never keep an answer that has no tag, or anything but a read', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: { a: 1 } }, { status: 200, body: { a: 2 } }]
    await api.get('/plain')
    await api.get('/plain')
    expect(sent(1)['If-None-Match']).toBeUndefined()
  })
})

describe('creates that may be sent twice', () => {
  const headersOf = (n: number) => (global.fetch as jest.Mock).mock.calls[n][1].headers as Record<string, string>

  it('carry the idempotency key when one is given, and only then', async () => {
    store.access = 'tok'
    replies = [{ status: 201, body: { id: 't1' } }, { status: 201, body: { id: 't2' } }]
    await api.post('/businesses/b1/transactions', { amount: 5 }, { idempotencyKey: 'key-12345' })
    await api.post('/businesses/b1/transactions', { amount: 6 })
    expect(headersOf(0)['Idempotency-Key']).toBe('key-12345')
    expect(headersOf(1)['Idempotency-Key']).toBeUndefined()
  })

  it('keep the same key when the token has to be renewed and the request is sent again', async () => {
    store.access = 'old'
    store.refresh = 'rt_1'
    replies = [{ status: 401, body: {} }, { status: 200, body: { accessToken: 'new', refreshToken: 'rt_2' } }, { status: 201, body: { id: 't1' } }]
    await api.post('/businesses/b1/transactions', { amount: 5 }, { idempotencyKey: 'key-67890' })
    expect(headersOf(0)['Idempotency-Key']).toBe('key-67890')
    expect(headersOf(2)['Idempotency-Key']).toBe('key-67890')
  })
})

describe('file uploads', () => {
  it('are sent as a form, without a JSON content type', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: { id: 't1' } }]
    const form = new FormData()
    form.append('note', 'x')
    await api.postForm('/businesses/b1/transactions/t1/receipt', form)
    const init = (global.fetch as jest.Mock).mock.calls[0][1]
    expect(init.body).toBe(form)
    expect(init.headers['Content-Type']).toBeUndefined()
    expect(init.headers.Authorization).toBe('Bearer tok')
  })
})

describe('requests', () => {
  it('go to /v1, carry the token, the platform and the app version', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: { ok: 1 } }]
    expect(await api.get('/businesses')).toEqual({ ok: 1 })
    expect(calls[0].url).toMatch(/\/v1\/businesses$/)
    expect(calls[0].auth).toBe('Bearer tok')
    const headers = (global.fetch as jest.Mock).mock.calls[0][1].headers
    expect(headers['X-Platform']).toBeTruthy()
    expect(headers['X-App-Version']).toBeTruthy()
  })

  it('public calls carry no token', async () => {
    store.access = 'tok'
    replies = [{ status: 200, body: {} }]
    await api.getPublic('/meta')
    expect(calls[0].auth).toBeNull()
  })

  it('turn a server error into one error with its code and request id', async () => {
    store.access = 'tok'
    replies = [{ status: 409, body: { code: 'conflict', message: 'The books are closed before 1 Oct 2026.', requestId: 'req-1' } }]
    const error = await api.post('/businesses/b/transactions', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'conflict', requestId: 'req-1', message: 'The books are closed before 1 Oct 2026.' })
  })

  it('join a list of validation messages', async () => {
    store.access = 'tok'
    replies = [{ status: 400, body: { code: 'bad_request', message: ['amount must be a positive number', 'date must be a date'] } }]
    const error = (await api.post('/x', {}).catch((e) => e)) as ApiError
    expect(error.message).toBe('amount must be a positive number date must be a date')
  })

  it('say "network" when there is no connection', async () => {
    store.access = 'tok'
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed')
    }) as unknown as typeof fetch
    const error = (await api.get('/x').catch((e) => e)) as ApiError
    expect(error.code).toBe('network')
  })

  it('tell the app when the version is too old (426)', async () => {
    store.access = 'tok'
    const seen = jest.fn()
    const off = onUpdateRequired(seen)
    replies = [{ status: 426, body: { code: 'app_update_required', minAppVersion: '1.2.0' } }]
    await api.get('/x').catch(() => undefined)
    expect(seen).toHaveBeenCalledWith('1.2.0')
    off()
  })
})

describe('keeping the session alive', () => {
  it('renews an expired access token with the refresh token and stores the new pair', async () => {
    store.refresh = 'rt_old'
    replies = [
      { status: 200, body: { accessToken: 'new-access', refreshToken: 'rt_new', refreshExpiresAt: '2027-01-01' } },
      { status: 200, body: { hello: 'you' } },
    ]
    // after the renewal the stored access token is what validAccessToken returns
    expect(await api.get('/auth/me')).toEqual({ hello: 'you' })
    expect(calls[0].url).toMatch(/\/auth\/refresh$/)
    expect(calls[0].body).toEqual({ refreshToken: 'rt_old' })
    expect(calls[1].auth).toBe('Bearer new-access')
    expect(store.refresh).toBe('rt_new')
  })

  it('renews once and retries when the server refuses the token (401)', async () => {
    store.access = 'stale'
    store.refresh = 'rt_old'
    replies = [
      { status: 401, body: { code: 'unauthorized' } },
      { status: 200, body: { accessToken: 'fresh', refreshToken: 'rt_new', refreshExpiresAt: '2027-01-01' } },
      { status: 200, body: { done: true } },
    ]
    expect(await api.get('/businesses')).toEqual({ done: true })
    expect(calls.map((c) => c.url.split('/v1')[1])).toEqual(['/businesses', '/auth/refresh', '/businesses'])
    expect(calls[2].auth).toBe('Bearer fresh')
  })

  it('several requests that find the token expired share ONE renewal', async () => {
    store.refresh = 'rt_old'
    let renewals = 0
    global.fetch = jest.fn(async (url: string) => {
      if (url.endsWith('/auth/refresh')) {
        renewals++
        await new Promise((r) => setTimeout(r, 20))
        return { ok: true, status: 200, headers: { get: () => null }, text: async (): Promise<string> => JSON.stringify({ accessToken: 'a', refreshToken: 'rt_new', refreshExpiresAt: 'x' }) }
      }
      return { ok: true, status: 200, headers: { get: () => null }, text: async (): Promise<string> => '{}' }
    }) as unknown as typeof fetch
    await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')])
    expect(renewals).toBe(1)
  })

  it('ends the session when the refresh token is refused', async () => {
    store.refresh = 'rt_reused'
    replies = [{ status: 401, body: { code: 'refresh_reused' } }]
    expect(await refreshSession()).toBe(false)
    expect(store.ended).toBe(1)
    expect(store.refresh).toBeNull()
  })

  it('does NOT sign anyone out when the server is only busy or asks for an update (429, 426)', async () => {
    for (const status of [429, 426, 408]) {
      store.refresh = 'rt_ok'
      store.ended = 0
      replies = [{ status, body: { code: 'busy' } }]
      expect(await refreshSession()).toBe(false)
      expect(store.ended).toBe(0)
      expect(store.refresh).toBe('rt_ok')
    }
  })

  it('does NOT sign anyone out just because there is no connection', async () => {
    store.refresh = 'rt_ok'
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed')
    }) as unknown as typeof fetch
    expect(await refreshSession()).toBe(false)
    expect(store.ended).toBe(0)
    expect(store.refresh).toBe('rt_ok')
  })

  it('has nothing to renew without a refresh token', async () => {
    expect(await refreshSession()).toBe(false)
    expect(calls).toHaveLength(0)
  })
})

describe('words for errors', () => {
  const t = (key: string) => ({ 'errors.network': 'No connection.', 'errors.generic': 'Something went wrong.', 'errors.unauthorized': 'Sign in again.' })[key] ?? key
  it('uses our own sentence for a code, the server’s sentence for a refusal it explained, and a safe one otherwise', () => {
    expect(describeError(new ApiError('x', 0, 'network'), t)).toBe('No connection.')
    expect(describeError(new ApiError('Please sign in', 401, 'unauthorized'), t)).toBe('Sign in again.')
    expect(describeError(new ApiError('The books are closed before 1 Oct 2026.', 409, 'conflict'), t)).toBe('The books are closed before 1 Oct 2026.')
    expect(describeError(new ApiError('boom', 500, 'something_new'), t)).toBe('Something went wrong.')
    expect(describeError(new Error('raw'), t)).toBe('Something went wrong.')
  })
})
