import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import Speed from '@/app/speed'
import { begin, end, homeShown, resetPerf } from '@/lib/perf'

jest.setTimeout(30000)

const mockRun = jest.fn()
const mockShare = jest.fn()

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: object) => (o && Object.keys(o).length ? `${key} ${JSON.stringify(o)}` : key),
  }),
}))
jest.mock('expo-device', () => ({
  modelName: 'Redmi 9A',
  osName: 'Android',
  osVersion: '10',
  totalMemory: 2 * 1024 ** 3,
}))
jest.mock('@/lib/offline/cache-storage', () => ({ cacheStorage: {} }))
jest.mock('@/lib/files', () => ({ shareText: (...args: unknown[]) => mockShare(...args) }))
jest.mock('@/lib/bench', () => ({
  BENCH_ROWS: 2900,
  BENCH_ENTRIES: 5000,
  runBenchmarks: (...args: unknown[]) => mockRun(...args),
}))

beforeEach(() => {
  mockRun.mockReset()
  mockShare.mockReset()
  resetPerf()
})

describe('the speed screen', () => {
  it('names the phone and waits to be asked', async () => {
    await render(<Speed />)
    expect(screen.getByText('Redmi 9A · Android 10 · speed.memory {"gb":"2.0"}')).toBeTruthy()
    expect(screen.getByText('speed.run')).toBeTruthy()
    expect(screen.getByText('speed.realNone')).toBeTruthy()
    expect(mockRun).not.toHaveBeenCalled()
  })

  it('runs the check, shows each job against its limit, and marks the slow ones', async () => {
    mockRun.mockImplementation(async (options: { tick: (t: unknown) => Promise<void> }) => {
      await options.tick({ id: 'parseSheet', ms: 1800, budget: 2500, ok: true })
      await options.tick({ id: 'renderCells', ms: 900, budget: 600, ok: false })
    })
    await render(<Speed />)
    await fireEvent.press(screen.getByText('speed.run'))
    expect(await screen.findByText('1800 ms ✓', {}, { timeout: 5000 })).toBeTruthy()
    expect(await screen.findByText('900 ms ✗', {}, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByText('speed.parseSheet {"count":2900}')).toBeTruthy()
    expect(await screen.findByText('speed.again', {}, { timeout: 5000 })).toBeTruthy()
  })

  it('says so when the check breaks, instead of showing half a result as a speed', async () => {
    mockRun.mockRejectedValue(new Error('boom'))
    await render(<Speed />)
    await fireEvent.press(screen.getByText('speed.run'))
    expect(await screen.findByText('speed.failed')).toBeTruthy()
  })

  it('shows how long the real screens took while the app was used', async () => {
    begin('openTable', 1000)
    end('openTable', 1400)
    homeShown()
    await render(<Speed />)
    expect(screen.getByText('400 ms ✓')).toBeTruthy()
    expect(screen.getByText(/speed\.openTable/)).toBeTruthy()
    expect(screen.getByText(/speed\.coldStartToHome/)).toBeTruthy()
  })

  it('shares the numbers as plain text, only when the person asks', async () => {
    mockRun.mockImplementation(async (options: { tick: (t: unknown) => Promise<void> }) => {
      await options.tick({ id: 'saveCopy', ms: 300, budget: 1500, ok: true })
    })
    await render(<Speed />)
    await fireEvent.press(screen.getByText('speed.run'))
    await waitFor(() => screen.getByText('speed.share'))
    await fireEvent.press(screen.getByText('speed.share'))
    expect(mockShare).toHaveBeenCalledTimes(1)
    const [text, name, mime] = mockShare.mock.calls[0]
    expect(text).toContain('Redmi 9A')
    expect(text).toContain('saveCopy: 300 ms')
    expect(name).toBe('finance-books-speed.txt')
    expect(mime).toBe('text/plain')
  })
})
