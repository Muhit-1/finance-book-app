import { clearSession, hasAccessToken, onSessionEnded, setAccessToken, tokenExpiry, validAccessToken } from './session'

// header.payload.signature with the payload { exp }
const jwt = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.y`

describe('the access token', () => {
  afterEach(() => clearSession())

  it('knows when a token stops working', () => {
    expect(tokenExpiry(jwt(1_800_000_000))).toBe(1_800_000_000_000)
    expect(tokenExpiry('not-a-token')).toBe(0)
    expect(tokenExpiry('a.b.c')).toBe(0)
  })

  it('is handed out only while it still has a margin left', () => {
    const now = 1_800_000_000_000
    setAccessToken(jwt(now / 1000 + 600))
    expect(validAccessToken(30_000, now)).not.toBeNull()
    // 20 s left is less than the 30 s margin: time to renew
    expect(validAccessToken(30_000, now + 580_000)).toBeNull()
    expect(validAccessToken(0, now + 580_000)).not.toBeNull()
    expect(validAccessToken(0, now + 601_000)).toBeNull()
  })

  it('is gone after signing out, and the app is told', async () => {
    setAccessToken(jwt(Math.floor(Date.now() / 1000) + 600))
    expect(hasAccessToken()).toBe(true)
    const ended = jest.fn()
    const off = onSessionEnded(ended)
    await clearSession()
    expect(hasAccessToken()).toBe(false)
    expect(ended).toHaveBeenCalledTimes(1)
    off()
    await clearSession()
    expect(ended).toHaveBeenCalledTimes(1)
  })
})
