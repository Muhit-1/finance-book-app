import { CopyStore, decideCopy, DEFAULT_PREFS, parsePrefs } from './copy-prefs'

const memory = () => {
  const data = new Map<string, string>()
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => void data.set(k, v),
    removeItem: async (k: string) => void data.delete(k),
  }
}

describe('decideCopy', () => {
  const on = DEFAULT_PREFS
  it('does nothing without a connection, even when asked', () => {
    expect(decideCopy(on, { online: false, kind: 'none' }, true)).toBe('offline')
  })
  it('downloads on Wi-Fi', () => {
    expect(decideCopy(on, { online: true, kind: 'wifi' })).toBe('yes')
  })
  it('waits for Wi-Fi when told to save mobile data', () => {
    expect(decideCopy(on, { online: true, kind: 'cellular' })).toBe('waitWifi')
    expect(decideCopy({ ...on, wifiOnly: false }, { online: true, kind: 'cellular' })).toBe('yes')
  })
  it('does nothing when switched off, unless the person asks for it now', () => {
    expect(decideCopy({ ...on, enabled: false }, { online: true, kind: 'wifi' })).toBe('off')
    expect(decideCopy({ ...on, enabled: false }, { online: true, kind: 'cellular' }, true)).toBe('yes')
  })
  it('an unknown connection type counts as fine', () => {
    expect(decideCopy(on, { online: true, kind: 'unknown' })).toBe('yes')
  })
})

describe('parsePrefs', () => {
  it('reads saved choices and ignores rubbish', () => {
    expect(parsePrefs('{"enabled":false,"wifiOnly":false}')).toEqual({ enabled: false, wifiOnly: false })
    expect(parsePrefs('{"enabled":"no"}')).toEqual(DEFAULT_PREFS)
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS)
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS)
  })
})

describe('CopyStore', () => {
  it('keeps the choices and tells listeners', async () => {
    const storage = memory()
    const store = new CopyStore(storage)
    const seen = jest.fn()
    store.subscribe(seen)
    await store.load()
    await store.setPrefs({ wifiOnly: false })
    expect(store.snapshot().prefs).toEqual({ enabled: true, wifiOnly: false })
    expect(seen).toHaveBeenCalled()
    // a new start reads them back
    const again = new CopyStore(storage)
    await again.load()
    expect(again.snapshot().prefs.wifiOnly).toBe(false)
  })

  it('keeps the last result per business and forgets it on request', async () => {
    const storage = memory()
    const store = new CopyStore(storage)
    const report = { at: '2026-10-26T10:00:00.000Z', tables: 2, rows: 10, entries: 5, capped: false }
    await store.saveReport('b1', report)
    expect(await new CopyStore(storage).report('b1')).toEqual(report)
    await store.forget('b1')
    expect(await new CopyStore(storage).report('b1')).toBeUndefined()
  })

  it('does not tell listeners when nothing changed', () => {
    const store = new CopyStore(memory())
    const seen = jest.fn()
    store.subscribe(seen)
    store.setPhase('idle')
    expect(seen).not.toHaveBeenCalled()
    store.setPhase('running')
    expect(seen).toHaveBeenCalledTimes(1)
  })
})
