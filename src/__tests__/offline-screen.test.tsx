import AsyncStorage from '@react-native-async-storage/async-storage'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import OfflineCopy from '@/app/offline'
import { copyStore, DEFAULT_PREFS } from '@/lib/offline/copy-prefs'

jest.setTimeout(30000)

const mockRun = jest.fn()
const mockConfirm = jest.fn()
const mockNotify = jest.fn()
let mockOnline = true
let mockNetType = 'wifi'
let mockAccess = 'owner'

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, o?: object) => (o ? `${key} ${JSON.stringify(o)}` : key) }),
}))
jest.mock('@react-native-community/netinfo', () => ({ useNetInfo: () => ({ type: mockNetType }) }))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: { id: 'b1', name: 'Shop', access: mockAccess } }),
}))
jest.mock('@/lib/offline/OfflineProvider', () => ({ useOffline: () => ({ online: mockOnline }) }))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ notify: mockNotify }) }))
jest.mock('@/lib/confirm', () => ({ confirm: (...args: unknown[]) => mockConfirm(...args) }))
jest.mock('@/lib/offline/copy-runner', () => ({
  runCopy: (...args: unknown[]) => mockRun(...args),
  netKind: (t: string) => t,
}))

const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
)

beforeEach(async () => {
  await AsyncStorage.clear()
  mockRun.mockReset().mockResolvedValue('yes')
  mockConfirm.mockReset().mockResolvedValue(true)
  mockNotify.mockReset()
  mockOnline = true
  mockNetType = 'wifi'
  mockAccess = 'owner'
  client.clear()
  await copyStore.forget('b1')
  await copyStore.setPrefs(DEFAULT_PREFS)
  copyStore.setPhase('idle')
})

describe('the offline copy screen', () => {
  it('says there is no full copy yet', async () => {
    await render(<OfflineCopy />, { wrapper })
    expect(await screen.findByText('offline.never')).toBeTruthy()
  })

  it('shows what is on the phone and when it was updated', async () => {
    await copyStore.saveReport('b1', { at: new Date().toISOString(), tables: 3, rows: 120, entries: 45, capped: false })
    await render(<OfflineCopy />, { wrapper })
    expect(await screen.findByText('offline.saved {"entries":45,"rows":120,"tables":3}')).toBeTruthy()
    expect(screen.getByText('offline.updated {"when":"offline.justNow"}')).toBeTruthy()
  })

  it('warns when a very large book was cut at the limit', async () => {
    await copyStore.saveReport('b1', {
      at: new Date().toISOString(),
      tables: 1,
      rows: 5000,
      entries: 5000,
      capped: true,
    })
    await render(<OfflineCopy />, { wrapper })
    expect(await screen.findByText('offline.capped')).toBeTruthy()
  })

  it('remembers the two choices', async () => {
    await render(<OfflineCopy />, { wrapper })
    const wifi = await screen.findByLabelText('offline.wifiOnly')
    await fireEvent(wifi, 'valueChange', false)
    await waitFor(() => expect(copyStore.snapshot().prefs.wifiOnly).toBe(false))
    await fireEvent(screen.getByLabelText('offline.keep'), 'valueChange', false)
    await waitFor(() => expect(copyStore.snapshot().prefs.enabled).toBe(false))
    expect(await AsyncStorage.getItem('offline-copy-prefs')).toBe(JSON.stringify({ enabled: false, wifiOnly: false }))
  })

  it('updates now, forcing the download, and says so', async () => {
    await render(<OfflineCopy />, { wrapper })
    await fireEvent.press(await screen.findByText('offline.updateNow'))
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1))
    expect(mockRun.mock.calls[0][1]).toMatchObject({
      businessId: 'b1',
      canSeeBooks: true,
      online: true,
      kind: 'wifi',
      force: true,
    })
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('offline.updatedNow'))
  })

  it('cannot update with no connection, and says so', async () => {
    mockOnline = false
    await render(<OfflineCopy />, { wrapper })
    expect(await screen.findByText('offline.noConnection')).toBeTruthy()
    expect(screen.getByLabelText('offline.updateNow').props.accessibilityState.disabled).toBe(true)
  })

  it('says it is waiting for Wi-Fi on mobile data', async () => {
    mockNetType = 'cellular'
    await render(<OfflineCopy />, { wrapper })
    expect(await screen.findByText('offline.waitWifi')).toBeTruthy()
  })

  it('removes the copy from the phone after asking, and keeps the other businesses', async () => {
    await copyStore.saveReport('b1', { at: new Date().toISOString(), tables: 1, rows: 3, entries: 2, capped: false })
    client.setQueryData(['offline-entries', 'b1'], { pages: [], pageParams: [] })
    client.setQueryData(['table-rows', 'b1', 't1', ''], { pages: [], pageParams: [] })
    client.setQueryData(['table-rows', 'b2', 't9', ''], { pages: [], pageParams: [] })
    client.setQueryData(['home', 'b1'], { ok: true })
    await render(<OfflineCopy />, { wrapper })
    await fireEvent.press(await screen.findByText('offline.remove'))
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('offline.removed'))
    expect(client.getQueryData(['offline-entries', 'b1'])).toBeUndefined()
    expect(client.getQueryData(['table-rows', 'b1', 't1', ''])).toBeUndefined()
    expect(client.getQueryData(['table-rows', 'b2', 't9', ''])).toBeDefined()
    expect(client.getQueryData(['home', 'b1'])).toBeDefined()
    expect(await AsyncStorage.getItem('offline-copy-report:b1')).toBeNull()
  })

  it('does nothing when the question is answered no', async () => {
    await copyStore.saveReport('b1', { at: new Date().toISOString(), tables: 1, rows: 3, entries: 2, capped: false })
    mockConfirm.mockResolvedValue(false)
    client.setQueryData(['offline-entries', 'b1'], { pages: [], pageParams: [] })
    await render(<OfflineCopy />, { wrapper })
    await fireEvent.press(await screen.findByText('offline.remove'))
    await act(async () => undefined)
    expect(client.getQueryData(['offline-entries', 'b1'])).toBeDefined()
    expect(mockNotify).not.toHaveBeenCalled()
  })

  it('tells someone who sees only part of the business that only that part is kept', async () => {
    mockAccess = 'table'
    await render(<OfflineCopy />, { wrapper })
    expect(await screen.findByText('offline.needsBooks')).toBeTruthy()
  })
})
