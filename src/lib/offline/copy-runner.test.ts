import { QueryClient } from '@tanstack/react-query'
import { copyStore, DEFAULT_PREFS } from './copy-prefs'
import { netKind, runCopy } from './copy-runner'

const mockSync = jest.fn()
const mockDownload = jest.fn()
jest.mock('../sync', () => ({ syncBusiness: (...args: unknown[]) => mockSync(...args) }))
jest.mock('./copy', () => ({ downloadCopy: (...args: unknown[]) => mockDownload(...args) }))

const client = new QueryClient()
const base = { businessId: 'b1', canSeeBooks: true, online: true, kind: 'wifi' as const }
const report = { at: '2026-10-26T10:00:00.000Z', tables: 2, rows: 10, entries: 5, capped: false }

beforeEach(async () => {
  mockSync.mockReset().mockResolvedValue(0)
  mockDownload.mockReset().mockResolvedValue(report)
  await copyStore.setPrefs(DEFAULT_PREFS)
  await copyStore.forget('b1')
  copyStore.setPhase('idle')
})

describe('netKind', () => {
  it('keeps the kinds the rules know and calls the rest other', () => {
    expect(netKind('wifi')).toBe('wifi')
    expect(netKind('cellular')).toBe('cellular')
    expect(netKind('none')).toBe('none')
    expect(netKind('vpn')).toBe('other')
    expect(netKind(undefined)).toBe('other')
  })
})

describe('runCopy', () => {
  it('on Wi-Fi asks what changed, downloads everything and keeps the result', async () => {
    expect(await runCopy(client, base)).toBe('yes')
    expect(mockSync).toHaveBeenCalledWith(client, 'b1')
    expect(mockDownload).toHaveBeenCalledWith(client, 'b1', { canSeeBooks: true, full: true })
    expect(copyStore.snapshot().reports.b1).toEqual(report)
    expect(copyStore.snapshot().phase).toBe('done')
  })

  it('on mobile data keeps only the first pages, and does not call that a full copy', async () => {
    expect(await runCopy(client, { ...base, kind: 'cellular' })).toBe('waitWifi')
    expect(mockDownload).toHaveBeenCalledWith(client, 'b1', { canSeeBooks: true, full: false })
    expect(copyStore.snapshot().reports.b1).toBeUndefined()
  })

  it('when the person asks, downloads everything even on mobile data', async () => {
    expect(await runCopy(client, { ...base, kind: 'cellular', force: true })).toBe('yes')
    expect(mockDownload).toHaveBeenCalledWith(client, 'b1', { canSeeBooks: true, full: true })
  })

  it('when switched off keeps only the first pages', async () => {
    await copyStore.setPrefs({ enabled: false })
    expect(await runCopy(client, base)).toBe('off')
    expect(mockDownload).toHaveBeenCalledWith(client, 'b1', { canSeeBooks: true, full: false })
  })

  it('with no connection does nothing at all', async () => {
    expect(await runCopy(client, { ...base, online: false, kind: 'none' })).toBe('offline')
    expect(mockSync).not.toHaveBeenCalled()
    expect(mockDownload).not.toHaveBeenCalled()
    expect(copyStore.snapshot().phase).toBe('idle')
  })

  it('a failed round is marked failed and does not crash', async () => {
    mockSync.mockRejectedValue(new Error('network'))
    expect(await runCopy(client, base)).toBe('failed')
    expect(copyStore.snapshot().phase).toBe('failed')
    expect(mockDownload).not.toHaveBeenCalled()
  })

  it('only one round runs at a time, and the next one can start after it', async () => {
    let finish: () => void = () => undefined
    mockDownload.mockImplementation(() => new Promise((resolve) => (finish = () => resolve(report))))
    const first = runCopy(client, base)
    const second = runCopy(client, base)
    expect(second).toBe(first)
    await new Promise((r) => setTimeout(r, 0))
    expect(copyStore.snapshot().phase).toBe('running')
    finish()
    await first
    mockDownload.mockResolvedValue(report)
    await runCopy(client, base)
    expect(mockSync).toHaveBeenCalledTimes(2)
  })
})
