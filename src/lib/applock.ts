/** The phone is locked again after the app has been in the background this long. */
export const LOCK_AFTER_MS = 30_000

/**
 * Whether to ask for the fingerprint, face or phone PIN when the app is opened or comes back to the front.
 *  - never when the lock is off
 *  - always on a cold start
 *  - when coming back, only after being away longer than the grace time (so a quick look at a message does not lock)
 */
export function shouldLock(opts: { enabled: boolean; coldStart: boolean; backgroundedAt: number | null; now: number; graceMs?: number }): boolean {
  if (!opts.enabled) return false
  if (opts.coldStart) return true
  if (opts.backgroundedAt === null) return false
  return opts.now - opts.backgroundedAt >= (opts.graceMs ?? LOCK_AFTER_MS)
}
