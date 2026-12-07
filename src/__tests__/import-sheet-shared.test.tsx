import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import ImportSheet from '@/app/import/sheet'
import { syntheticCsv } from '@/lib/bench'

jest.setTimeout(30000)

const mockImport = jest.fn()
const mockRead = jest.fn()
const mockChoose = jest.fn()
let mockParams: Record<string, string> = {}

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key),
  }),
}))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: { id: 'b1', name: 'Shop', currency: 'BDT', access: 'owner' } }),
}))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ notify: jest.fn() }) }))
jest.mock('@/lib/api/hooks', () => ({ useHome: () => ({ data: { accounts: [{ id: 'a1' }] } }) }))
jest.mock('@/lib/import/useCashbookRunner', () => ({ useCashbookRunner: () => undefined }))
jest.mock('@/lib/api/client', () => ({ describeError: () => 'error text', ApiError: class extends Error {} }))
jest.mock('@/lib/api/tables', () => ({
  importSheet: (...args: unknown[]) => mockImport(...args),
  undoImport: jest.fn(),
}))
jest.mock('@/lib/pick', () => ({
  chooseSpreadsheet: () => mockChoose(),
  readSheetFile: (...args: unknown[]) => mockRead(...args),
}))

const report = {
  importBatchId: 'batch1',
  tables: [{ id: 't1', name: 'Orders' }],
  formulas: { checked: 0, matched: 0, differ: 0, samples: [] },
  links: { linked: 0, unlinked: 0, samples: [] },
  dropped: { count: 0 },
  rules: [],
  posted: 0,
}

const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
)
const csvBytes = (rows: number) => new TextEncoder().encode(syntheticCsv(rows))

beforeEach(() => {
  mockImport.mockReset().mockResolvedValue(report)
  mockRead.mockReset()
  mockChoose.mockReset()
  mockParams = {}
})

describe('Upload a sheet', () => {
  it('waits for a file when nothing was shared', async () => {
    await render(<ImportSheet />, { wrapper })
    expect(screen.getByText('import.chooseFile')).toBeTruthy()
    expect(mockRead).not.toHaveBeenCalled()
  })

  it('opens a workbook shared from another app straight at the review, without picking a file', async () => {
    mockParams = {
      sharedUri: 'content://files/orders.csv',
      sharedName: 'orders.csv',
      sharedMime: 'text/csv',
      sharedSize: '2000',
    }
    const bytes = csvBytes(30)
    mockRead.mockResolvedValue({ sheet: { name: 'orders.csv', size: bytes.length, bytes } })
    await render(<ImportSheet />, { wrapper })
    expect(await screen.findByText(/import\.fileSummary .*orders\.csv/)).toBeTruthy()
    expect(mockRead).toHaveBeenCalledWith('content://files/orders.csv', 'orders.csv', 2000)
    expect(mockChoose).not.toHaveBeenCalled()
    // the server checks the plan, a moment after the choices stop changing
    await waitFor(() => expect(mockImport).toHaveBeenCalledWith('b1', expect.anything(), true))
  })

  it('creates the tables from a shared file, only when the person presses the button', async () => {
    mockParams = { sharedUri: 'content://files/orders.csv', sharedName: 'orders.csv', sharedMime: 'text/csv' }
    const bytes = csvBytes(30)
    mockRead.mockResolvedValue({ sheet: { name: 'orders.csv', size: bytes.length, bytes } })
    await render(<ImportSheet />, { wrapper })
    await waitFor(() => expect(mockImport).toHaveBeenCalledTimes(1))
    expect(mockImport.mock.calls[0][2]).toBe(true)
    await fireEvent.press(await screen.findByText('import.createTables'))
    await waitFor(() => expect(mockImport).toHaveBeenCalledTimes(2))
    expect(mockImport.mock.calls[1][2]).toBe(false)
    expect(await screen.findByText('import.ready2')).toBeTruthy()
  })

  it('says so when the shared file cannot be read', async () => {
    mockParams = { sharedUri: 'content://files/gone.csv', sharedName: 'gone.csv', sharedMime: 'text/csv' }
    mockRead.mockResolvedValue({ failed: true })
    await render(<ImportSheet />, { wrapper })
    expect(await screen.findByText('import.fileFailed')).toBeTruthy()
    expect(mockImport).not.toHaveBeenCalled()
  })

  it('refuses a shared file that is not a workbook (a macro file, for example)', async () => {
    mockParams = {
      sharedUri: 'content://files/macro.xlsm',
      sharedName: 'macro.xlsm',
      sharedMime: 'application/vnd.ms-excel.sheet.macroEnabled.12',
    }
    await render(<ImportSheet />, { wrapper })
    await new Promise((r) => setTimeout(r, 30))
    expect(mockRead).not.toHaveBeenCalled()
    expect(screen.getByText('import.chooseFile')).toBeTruthy()
  })

  it('a picture shared by mistake does not start an upload', async () => {
    mockParams = { sharedUri: 'content://gallery/a.jpg', sharedName: 'a.jpg', sharedMime: 'image/jpeg' }
    await render(<ImportSheet />, { wrapper })
    await new Promise((r) => setTimeout(r, 30))
    expect(mockRead).not.toHaveBeenCalled()
  })
})
