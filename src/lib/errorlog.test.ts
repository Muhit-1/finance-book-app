import { clearLog, logError, logText, MAX_ENTRIES, readLog, redact } from './errorlog'

const mockStore: Record<string, string> = {}
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore[k] ?? null,
    setItem: async (k: string, v: string) => void (mockStore[k] = v),
    removeItem: async (k: string) => void delete mockStore[k],
  },
}))


describe('redact', () => {
  it('takes out tokens, emails and long numbers', () => {
    expect(redact('Authorization: Bearer abc.def-123_xyz failed')).toBe('Authorization: Bearer [removed] failed')
    expect(redact('refresh rt_AbCdEfGhIjKl1234 refused')).toBe('refresh [token removed] refused')
    expect(redact('sign-in of owner@example.com failed')).toBe('sign-in of [email removed] failed')
    expect(redact('amount 1,234,567.50 and account 0123456789')).toBe('amount [number removed] and account [number removed]')
    expect(redact('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.abcdefghij')).toBe('[token removed]')
  })
  it('leaves ordinary words and small numbers alone', () => {
    expect(redact('The books are closed before 1 Oct 2026.')).toBe('The books are closed before 1 Oct 2026.')
  })
  it('keeps messages short', () => {
    expect(redact('x'.repeat(1000))).toHaveLength(300)
  })
})

describe('the log', () => {
  beforeEach(async () => clearLog())

  it('keeps the newest first, with where and what, cleaned', async () => {
    await logError('api', new Error('Network request failed for owner@example.com'), 'req-1')
    await logError('screen', 'something else')
    const list = await readLog()
    expect(list.map((e) => e.where)).toEqual(['screen', 'api'])
    expect(list[1]).toMatchObject({ message: 'Error: Network request failed for [email removed]', requestId: 'req-1' })
  })

  it('keeps only the last hundred', async () => {
    for (let i = 0; i < MAX_ENTRIES + 5; i++) await logError('api', `problem ${i}`)
    const list = await readLog()
    expect(list).toHaveLength(MAX_ENTRIES)
    expect(list[0].message).toBe(`problem ${MAX_ENTRIES + 4}`)
  })

  it('can be cleared, and written as text', async () => {
    await logError('api', 'one', 'r1')
    expect(logText(await readLog())).toMatch(/\[api\] one \(request r1\)$/)
    await clearLog()
    expect(await readLog()).toEqual([])
  })
})
