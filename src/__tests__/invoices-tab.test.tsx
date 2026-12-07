import { fireEvent, render, screen } from '@testing-library/react-native'
import Invoices from '@/app/(tabs)/invoices'

jest.setTimeout(30000)

const mockPush = jest.fn()
const mockStatus = jest.fn()
const mockRemove = jest.fn()
const mockConfirm = jest.fn()
let mockAccess = 'owner'

const invoice = (id: string, number: string, status: string, client: string) => ({ id, number, status, client: { name: client }, dueDate: '2026-11-01', total: 100 })
const mockInvoices = [invoice('i1', '1001', 'DRAFT', 'Rahim Traders'), invoice('i2', '1002', 'SENT', 'Karim Store'), invoice('i3', '1003', 'PAID', 'Rahim Traders')]

jest.mock('@shopify/flash-list', () => {
  const { View } = jest.requireActual('react-native')
  return {
    FlashList: ({ data, renderItem, ListEmptyComponent }: { data: unknown[]; renderItem: (info: { item: unknown; index: number }) => unknown; ListEmptyComponent?: unknown }) => (
      <View>
        {data.map((item, index) => (
          <View key={index}>{renderItem({ item, index }) as never}</View>
        ))}
        {data.length === 0 ? (ListEmptyComponent as never) : null}
      </View>
    ),
  }
})
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key) }) }))
jest.mock('@/lib/BusinessContext', () => ({ useBusiness: () => ({ business: { id: 'b1', name: 'Shop', currency: 'BDT', access: mockAccess } }) }))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ notify: jest.fn() }) }))
jest.mock('@/components/PostingSheet', () => {
  const { Text } = jest.requireActual('react-native')
  return { PostingSheet: ({ visible }: { visible: boolean }) => (visible ? <Text>posting open</Text> : null) }
})
jest.mock('@/lib/confirm', () => ({ confirm: (...args: unknown[]) => mockConfirm(...args) }))
jest.mock('@/lib/api/client', () => ({ describeError: () => 'error text' }))
jest.mock('@/lib/api/invoices', () => ({
  useInvoices: () => ({ data: mockInvoices, error: null, isLoading: false, refetch: jest.fn(), isRefetching: false }),
  useUpdateInvoiceStatus: () => ({ mutateAsync: mockStatus }),
  useDeleteInvoice: () => ({ mutateAsync: mockRemove }),
}))

beforeEach(() => {
  mockPush.mockReset()
  mockStatus.mockReset().mockResolvedValue({})
  mockRemove.mockReset().mockResolvedValue(undefined)
  mockConfirm.mockReset().mockResolvedValue(true)
  mockAccess = 'owner'
})

describe('the Invoices tab', () => {
  it('has a search line, status tabs with their counts and no Cancelled tab while none is cancelled', async () => {
    await render(<Invoices />)
    expect(screen.getByLabelText('invoices.search')).toBeTruthy()
    expect(screen.getByLabelText('common.all 3')).toBeTruthy()
    expect(screen.getByLabelText('invoices.status_DRAFT 1')).toBeTruthy()
    expect(screen.getByLabelText('invoices.status_PAID 1')).toBeTruthy()
    expect(screen.queryByLabelText(/status_CANCELLED/)).toBeNull()
  })

  it('a status tab narrows the list, and the search finds by client', async () => {
    await render(<Invoices />)
    await fireEvent.press(screen.getByLabelText('invoices.status_SENT 1'))
    expect(screen.queryByText('#1001')).toBeNull()
    expect(screen.getByText('#1002')).toBeTruthy()
    await fireEvent.press(screen.getByLabelText('common.all 3'))
    await fireEvent.changeText(screen.getByLabelText('invoices.search'), 'rahim')
    expect(screen.getByText('#1001')).toBeTruthy()
    expect(screen.getByText('#1003')).toBeTruthy()
    expect(screen.queryByText('#1002')).toBeNull()
    await fireEvent.changeText(screen.getByLabelText('invoices.search'), 'nobody')
    expect(screen.getByText('invoices.noMatch')).toBeTruthy()
  })

  it('opens an invoice when its row is pressed', async () => {
    await render(<Invoices />)
    await fireEvent.press(screen.getByLabelText('invoices.number 1002, Karim Store'))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/invoices/[id]', params: { id: 'i2' } })
  })

  it('the ⋮ of a draft offers Open, Change, the moves it can make and Delete', async () => {
    await render(<Invoices />)
    await fireEvent.press(screen.getByLabelText('invoices.rowActions {"number":"1001"}'))
    expect(screen.getByLabelText('invoices.open')).toBeTruthy()
    expect(screen.getByLabelText('common.edit')).toBeTruthy()
    expect(screen.getByLabelText('invoices.action_SENT')).toBeTruthy()
    expect(screen.getByLabelText('invoices.action_CANCELLED')).toBeTruthy()
    expect(screen.getByLabelText('common.delete')).toBeTruthy()
  })

  it('the ⋮ of a sent invoice cannot change or delete it, and a move goes to the server', async () => {
    await render(<Invoices />)
    await fireEvent.press(screen.getByLabelText('invoices.rowActions {"number":"1002"}'))
    expect(screen.queryByLabelText('common.edit')).toBeNull()
    expect(screen.queryByLabelText('common.delete')).toBeNull()
    await fireEvent.press(screen.getByLabelText('invoices.action_PAID'))
    expect(mockStatus).toHaveBeenCalledWith({ id: 'i2', status: 'PAID' })
  })

  it('deletes a draft after asking', async () => {
    await render(<Invoices />)
    await fireEvent.press(screen.getByLabelText('invoices.rowActions {"number":"1001"}'))
    await fireEvent.press(screen.getByLabelText('common.delete'))
    expect(mockConfirm).toHaveBeenCalledTimes(1)
    expect(mockRemove).toHaveBeenCalledWith('i1')
  })

  it('More holds Clients and Posts to Cash book', async () => {
    await render(<Invoices />)
    await fireEvent.press(screen.getByLabelText('invoices.more'))
    await fireEvent.press(screen.getByLabelText('invoices.clients'))
    expect(mockPush).toHaveBeenCalledWith('/clients')
    await fireEvent.press(screen.getByLabelText('invoices.more'))
    await fireEvent.press(screen.getByLabelText('posting.title'))
    expect(screen.getByText('posting open')).toBeTruthy()
  })

  it('someone who can only look gets no new-invoice button, no changes and no posting', async () => {
    mockAccess = 'view'
    await render(<Invoices />)
    expect(screen.queryByLabelText('invoices.new')).toBeNull()
    await fireEvent.press(screen.getByLabelText('invoices.rowActions {"number":"1001"}'))
    expect(screen.queryByLabelText('common.edit')).toBeNull()
    expect(screen.queryByLabelText('invoices.action_SENT')).toBeNull()
  })
})
