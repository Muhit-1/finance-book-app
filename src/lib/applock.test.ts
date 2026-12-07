import { LOCK_AFTER_MS, shouldLock } from './applock'

describe('shouldLock', () => {
  it('never locks when the lock is off', () => {
    expect(shouldLock({ enabled: false, coldStart: true, backgroundedAt: 0, now: 10 * LOCK_AFTER_MS })).toBe(false)
  })
  it('always locks on a fresh start', () => {
    expect(shouldLock({ enabled: true, coldStart: true, backgroundedAt: null, now: 1 })).toBe(true)
  })
  it('does not lock for a quick trip away, and does after the grace time', () => {
    expect(shouldLock({ enabled: true, coldStart: false, backgroundedAt: 1000, now: 1000 + LOCK_AFTER_MS - 1 })).toBe(false)
    expect(shouldLock({ enabled: true, coldStart: false, backgroundedAt: 1000, now: 1000 + LOCK_AFTER_MS })).toBe(true)
  })
  it('does not lock if the app was never in the background', () => {
    expect(shouldLock({ enabled: true, coldStart: false, backgroundedAt: null, now: 5 })).toBe(false)
  })
})
