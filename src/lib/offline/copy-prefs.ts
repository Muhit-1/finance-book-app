import AsyncStorage from '@react-native-async-storage/async-storage'
import type { CopyReport } from './copy'

// The person's choices about the full copy, and what the last round saved. Kept on the phone.

export interface CopyPrefs {
  /** keep every entry and row on the phone (the first page of each table is always kept) */
  enabled: boolean
  /** download the whole copy only on Wi-Fi, so mobile data is not used up */
  wifiOnly: boolean
}

export const DEFAULT_PREFS: CopyPrefs = { enabled: true, wifiOnly: true }

export type NetKind = 'wifi' | 'cellular' | 'ethernet' | 'other' | 'none' | 'unknown'

export type CopyDecision = 'yes' | 'off' | 'waitWifi' | 'offline'

/** Should the whole copy be downloaded now? `force` is the person's own "Update now". */
export function decideCopy(prefs: CopyPrefs, net: { online: boolean; kind: NetKind }, force = false): CopyDecision {
  if (!net.online) return 'offline'
  if (force) return 'yes'
  if (!prefs.enabled) return 'off'
  if (prefs.wifiOnly && net.kind === 'cellular') return 'waitWifi'
  return 'yes'
}

/** saved text -> prefs; anything odd falls back to the defaults */
export function parsePrefs(raw: string | null): CopyPrefs {
  if (!raw) return DEFAULT_PREFS
  try {
    const value = JSON.parse(raw) as Partial<CopyPrefs>
    return {
      enabled: typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_PREFS.enabled,
      wifiOnly: typeof value.wifiOnly === 'boolean' ? value.wifiOnly : DEFAULT_PREFS.wifiOnly,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export type CopyPhase = 'idle' | 'running' | 'done' | 'failed'

export interface CopyState {
  prefs: CopyPrefs
  phase: CopyPhase
  /** what the last finished round saved, per business */
  reports: Record<string, CopyReport>
}

const PREFS_KEY = 'offline-copy-prefs'
const REPORT_KEY = (businessId: string) => `offline-copy-report:${businessId}`

/** A small observable store (for useSyncExternalStore): the choices, whether a round is running, the last results. */
export class CopyStore {
  private state: CopyState = { prefs: DEFAULT_PREFS, phase: 'idle', reports: {} }
  private listeners = new Set<() => void>()
  private loaded = false

  constructor(
    private readonly storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'> = AsyncStorage,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  snapshot = () => this.state

  private set(next: Partial<CopyState>) {
    this.state = { ...this.state, ...next }
    for (const listener of this.listeners) listener()
  }

  async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    this.set({ prefs: parsePrefs(await this.storage.getItem(PREFS_KEY).catch(() => null)) })
  }

  async setPrefs(change: Partial<CopyPrefs>): Promise<void> {
    const prefs = { ...this.state.prefs, ...change }
    this.set({ prefs })
    await this.storage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => undefined)
  }

  setPhase(phase: CopyPhase) {
    if (this.state.phase !== phase) this.set({ phase })
  }

  /** the last result for a business, from memory or from the phone */
  async report(businessId: string): Promise<CopyReport | undefined> {
    const known = this.state.reports[businessId]
    if (known) return known
    try {
      const raw = await this.storage.getItem(REPORT_KEY(businessId))
      const value = raw ? (JSON.parse(raw) as CopyReport) : undefined
      if (value && typeof value.at === 'string') {
        this.set({ reports: { ...this.state.reports, [businessId]: value } })
        return value
      }
    } catch {
      // no readable report yet
    }
    return undefined
  }

  async saveReport(businessId: string, report: CopyReport): Promise<void> {
    this.set({ reports: { ...this.state.reports, [businessId]: report } })
    await this.storage.setItem(REPORT_KEY(businessId), JSON.stringify(report)).catch(() => undefined)
  }

  async forget(businessId: string): Promise<void> {
    const { [businessId]: _gone, ...rest } = this.state.reports
    this.set({ reports: rest })
    await this.storage.removeItem(REPORT_KEY(businessId)).catch(() => undefined)
  }
}

export const copyStore = new CopyStore()
