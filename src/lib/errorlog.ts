import AsyncStorage from '@react-native-async-storage/async-storage'

// A small log of what went wrong, kept only on this phone (nothing is sent anywhere). It lets the owner look at
// or share the last problems when something misbehaves. It never keeps tokens, emails, amounts or other long
// numbers: every message is cleaned first.

const KEY = 'error-log'
export const MAX_ENTRIES = 100
const MAX_MESSAGE = 300

export interface LogEntry {
  at: string
  /** where it happened: "screen", "api", "unhandled" */
  where: string
  message: string
  requestId?: string
}

/** Takes out what must never be written down. */
export function redact(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [removed]')
    .replace(/\brt_[A-Za-z0-9_-]{8,}/g, '[token removed]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '[token removed]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email removed]')
    .replace(/\d[\d,.\s]{5,}\d/g, '[number removed]')
    .slice(0, MAX_MESSAGE)
}

let entries: LogEntry[] | null = null

async function load(): Promise<LogEntry[]> {
  if (entries) return entries
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    entries = Array.isArray(parsed) ? (parsed as LogEntry[]) : []
  } catch {
    entries = []
  }
  return entries
}

export async function logError(where: string, error: unknown, requestId?: string): Promise<void> {
  const message = redact(error instanceof Error ? `${error.name}: ${error.message}` : String(error))
  const list = await load()
  list.push({ at: new Date().toISOString(), where, message, ...(requestId ? { requestId } : {}) })
  if (list.length > MAX_ENTRIES) list.splice(0, list.length - MAX_ENTRIES)
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // the log is best effort
  }
}

export async function readLog(): Promise<LogEntry[]> {
  return [...(await load())].reverse()
}

export async function clearLog(): Promise<void> {
  entries = []
  try {
    await AsyncStorage.removeItem(KEY)
  } catch {
    // nothing to do
  }
}

/** the log as plain text, for sharing */
export function logText(list: LogEntry[]): string {
  return list.map((e) => `${e.at} [${e.where}] ${e.message}${e.requestId ? ` (request ${e.requestId})` : ''}`).join('\n')
}

/** reports errors nobody caught (once, at start) */
export function installGlobalHandler(): void {
  const utils = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils
  if (!utils) return
  const previous = utils.getGlobalHandler()
  utils.setGlobalHandler((error, fatal) => {
    void logError(fatal ? 'crash' : 'unhandled', error)
    previous(error, fatal)
  })
}
