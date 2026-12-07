import { sinceText } from './copy-text'

const t = (key: string, options?: Record<string, unknown>) => `${key}${options ? `:${options.count}` : ''}`
const now = Date.parse('2026-10-26T12:00:00Z')

describe('sinceText', () => {
  it('speaks in minutes, hours and days', () => {
    expect(sinceText('2026-10-26T11:59:40Z', now, t)).toBe('offline.justNow')
    expect(sinceText('2026-10-26T11:55:00Z', now, t)).toBe('offline.minutesAgo:5')
    expect(sinceText('2026-10-26T09:00:00Z', now, t)).toBe('offline.hoursAgo:3')
    expect(sinceText('2026-10-24T11:00:00Z', now, t)).toBe('offline.daysAgo:2')
  })
  it('a time in the future counts as just now', () => {
    expect(sinceText('2026-10-26T12:05:00Z', now, t)).toBe('offline.justNow')
  })
})
