// Speed: the budgets the app is held to on a low-end phone (Android 8, 2 GB), and the small timers that measure the
// real screens on the real phone. Nothing here is sent anywhere: the numbers are for the Speed screen and for the
// owner to share by hand.

/** milliseconds, on a low-end phone */
export const BUDGETS = {
  coldStartToHome: 3000,
  openCashbook: 1000,
  openTable: 1000,
  parseSheet: 2500,
  renderCells: 600,
  searchEntries: 400,
  saveCopy: 1500,
  fileSpeed: 1500,
  formatAmounts: 400,
} as const

export type BudgetId = keyof typeof BUDGETS

export interface Timing {
  id: BudgetId
  ms: number
  budget: number
  ok: boolean
}

export function judge(id: BudgetId, ms: number): Timing {
  const budget = BUDGETS[id]
  return { id, ms: Math.round(ms), budget, ok: ms <= budget }
}

// --- timers for the real screens ---

const started = Date.now()
const spans = new Map<BudgetId, number>()
const waiting = new Map<string, number>()

/** milliseconds since the app's code started */
export const sinceStart = (now: number = Date.now()) => now - started

/** A screen calls this when it opens, and `end` when its data is on screen; only the first time per screen counts. */
export function begin(id: BudgetId, now: number = Date.now()): void {
  if (!spans.has(id) && !waiting.has(id)) waiting.set(id, now)
}

export function end(id: BudgetId, now: number = Date.now()): void {
  const from = waiting.get(id)
  if (from === undefined) return
  waiting.delete(id)
  spans.set(id, now - from)
}

/** the cold start counts from the app's first line of code to the first Home screen with data */
export function homeShown(now: number = Date.now()): void {
  if (!spans.has('coldStartToHome')) spans.set('coldStartToHome', sinceStart(now))
}

export function measured(): Timing[] {
  return [...spans.entries()].map(([id, ms]) => judge(id, ms))
}

/** for tests */
export function resetPerf(): void {
  spans.clear()
  waiting.clear()
}

export function timingsText(label: string, rows: Timing[]): string {
  return [label, ...rows.map((r) => `${r.ok ? 'ok  ' : 'SLOW'} ${r.id}: ${r.ms} ms (budget ${r.budget} ms)`)].join('\n')
}
