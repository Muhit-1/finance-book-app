import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import Tables from '@/app/(tabs)/tables'

jest.setTimeout(30000)

const mockPush = jest.fn()
const mockSetParams = jest.fn()
const mockApply = jest.fn()
const mockReorder = jest.fn()
const mockRemove = jest.fn()
const mockNotify = jest.fn()
const mockDeleteWithUndo = jest.fn()
const mockConfirm = jest.fn()
let mockStart: string | undefined

const sheet = (id: string, name: string, over: Record<string, unknown> = {}) => ({ id, name, kind: 'TABLE', color: null, rowCount: 3, canEdit: true, canDesign: true, rules: [], fields: [], fnRows: [], views: [], ...over })
let mockTables = [sheet('t1', 'Orders'), sheet('t2', 'Costs', { rules: [{ id: 'r', enabled: true }] })]

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, setParams: mockSetParams }), useLocalSearchParams: () => ({ start: mockStart }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key) }) }))
jest.mock('@/lib/BusinessContext', () => ({ useBusiness: () => ({ business: { id: 'b1', name: 'Shop', access: 'owner' } }) }))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ notify: mockNotify, deleteWithUndo: mockDeleteWithUndo, hidden: new Set() }) }))
jest.mock('@/lib/confirm', () => ({ confirm: (...args: unknown[]) => mockConfirm(...args) }))
jest.mock('@/lib/offline/OfflineProvider', () => ({ useOffline: () => ({ online: true, waiting: 0, failed: 0, sending: false, flushNow: jest.fn() }) }))
jest.mock('@/components/tables/TableEditSheet', () => ({ TableEditSheet: ({ table }: { table: { name: string } }) => `editing ${table.name}` }))
jest.mock('@/lib/api/client', () => ({ describeError: () => 'error text' }))
jest.mock('@/lib/api/tables', () => ({
  useTables: () => ({ data: mockTables, error: null, isLoading: false, refetch: jest.fn(), isRefetching: false }),
  useTemplates: () => ({ data: [{ key: 'orders', name: 'Orders template', description: 'Customers and orders', tables: ['Orders'] }], isLoading: false }),
  useApplyTemplate: () => ({ mutateAsync: mockApply }),
  useReorderTables: () => ({ mutate: mockReorder }),
  useDeleteTable: () => ({ mutateAsync: mockRemove }),
  useCreateTable: () => ({ mutateAsync: jest.fn(), isPending: false }),
}))

beforeEach(() => {
  mockPush.mockReset()
  mockSetParams.mockReset()
  mockApply.mockReset().mockResolvedValue([{ id: 'new1' }])
  mockReorder.mockReset()
  mockRemove.mockReset()
  mockNotify.mockReset()
  mockDeleteWithUndo.mockReset()
  mockConfirm.mockReset().mockResolvedValue(true)
  mockStart = undefined
  mockTables = [sheet('t1', 'Orders'), sheet('t2', 'Costs', { rules: [{ id: 'r', enabled: true }] })]
})

describe('the Sheets tab', () => {
  it('has a clear New sheet button at the top, and a menu button on every sheet', async () => {
    await render(<Tables />)
    expect(screen.getByLabelText('sheets.new')).toBeTruthy()
    expect(screen.getByLabelText('sheets.menu {"name":"Orders"}')).toBeTruthy()
    expect(screen.getByLabelText('sheets.menu {"name":"Costs"}')).toBeTruthy()
  })

  it('New sheet offers a blank sheet, the templates and Upload my sheet', async () => {
    await render(<Tables />)
    await fireEvent.press(screen.getByLabelText('sheets.new'))
    expect(screen.getByLabelText('sheets.blank')).toBeTruthy()
    expect(screen.getByLabelText('Orders template')).toBeTruthy()
    await fireEvent.press(screen.getByLabelText('sheets.upload'))
    expect(mockPush).toHaveBeenCalledWith('/import/sheet')
  })

  it('adds a template and opens its first sheet', async () => {
    await render(<Tables />)
    await fireEvent.press(screen.getByLabelText('sheets.new'))
    await fireEvent.press(screen.getByLabelText('Orders template'))
    await waitFor(() => expect(mockApply).toHaveBeenCalledWith('orders'))
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/table/[id]', params: { id: 'new1' } }))
    expect(mockNotify).toHaveBeenCalledWith('sheets.added')
  })

  it('opens already showing the New sheet menu when Home or the Cash book asked for templates', async () => {
    mockStart = 'templates'
    await render(<Tables />)
    expect(screen.getByLabelText('Orders template')).toBeTruthy()
  })

  it('the menu of a sheet has Rename, Posts to Cash book, moving and Delete sheet', async () => {
    await render(<Tables />)
    await fireEvent.press(screen.getByLabelText('sheets.menu {"name":"Costs"}'))
    expect(screen.getByLabelText('sheets.rename')).toBeTruthy()
    expect(screen.getByLabelText('posting.title')).toBeTruthy()
    expect(screen.getByLabelText('sheets.delete')).toBeTruthy()
    await fireEvent.press(screen.getByLabelText('posting.title'))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/table/[id]/rules', params: { id: 't2' } })
  })

  it('moves a sheet up from its menu', async () => {
    await render(<Tables />)
    await fireEvent.press(screen.getByLabelText('sheets.menu {"name":"Costs"}'))
    await fireEvent.press(screen.getByLabelText('tablex.moveUp'))
    expect(mockReorder).toHaveBeenCalledWith(['t2', 't1'])
  })

  it('deleting asks first, and then can be undone', async () => {
    await render(<Tables />)
    await fireEvent.press(screen.getByLabelText('sheets.menu {"name":"Orders"}'))
    await fireEvent.press(screen.getByLabelText('sheets.delete'))
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mockDeleteWithUndo).toHaveBeenCalledTimes(1))
    expect(mockDeleteWithUndo.mock.calls[0][0]).toMatchObject({ id: 't1', message: 'tablex.deleted' })
  })

  it('does nothing when the question is answered no', async () => {
    mockConfirm.mockResolvedValue(false)
    await render(<Tables />)
    await fireEvent.press(screen.getByLabelText('sheets.menu {"name":"Orders"}'))
    await fireEvent.press(screen.getByLabelText('sheets.delete'))
    await waitFor(() => expect(mockConfirm).toHaveBeenCalled())
    expect(mockDeleteWithUndo).not.toHaveBeenCalled()
  })

  it('someone who may only look gets no New sheet button and no menus', async () => {
    mockTables = [sheet('t1', 'Orders', { canDesign: false, canEdit: false })]
    await render(<Tables />)
    expect(screen.queryByLabelText('sheets.new')).toBeNull()
    expect(screen.queryByLabelText('sheets.menu {"name":"Orders"}')).toBeNull()
  })
})
