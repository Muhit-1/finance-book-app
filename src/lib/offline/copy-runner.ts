import type { QueryClient } from '@tanstack/react-query'
import { syncBusiness } from '../sync'
import { downloadCopy } from './copy'
import { copyStore, decideCopy, type CopyDecision, type NetKind } from './copy-prefs'

// One round of keeping the phone's copy fresh: ask what changed, fetch again only that, then top up the copy. Used by
// the background timer and by "Update now"; only one round runs at a time.

let running: Promise<CopyDecision | 'failed'> | null = null

/** NetInfo's connection type as the few kinds the rules care about */
export function netKind(type: string | undefined): NetKind {
  if (type === 'wifi' || type === 'cellular' || type === 'ethernet' || type === 'none' || type === 'unknown')
    return type
  return 'other'
}

export interface RunOptions {
  businessId: string
  canSeeBooks: boolean
  online: boolean
  kind: NetKind
  /** "Update now": download even when switched off or on mobile data */
  force?: boolean
}

export function runCopy(queryClient: QueryClient, opts: RunOptions): Promise<CopyDecision | 'failed'> {
  if (running) return running
  running = (async () => {
    const decision = decideCopy(copyStore.snapshot().prefs, { online: opts.online, kind: opts.kind }, opts.force)
    if (decision === 'offline') return decision
    copyStore.setPhase('running')
    try {
      await syncBusiness(queryClient, opts.businessId)
      const report = await downloadCopy(queryClient, opts.businessId, {
        canSeeBooks: opts.canSeeBooks,
        full: decision === 'yes',
      })
      if (decision === 'yes') await copyStore.saveReport(opts.businessId, report)
      copyStore.setPhase('done')
      return decision
    } catch {
      // no connection or a busy server: the next round tries again
      copyStore.setPhase('failed')
      return 'failed' as const
    }
  })().finally(() => {
    running = null
  })
  return running
}
