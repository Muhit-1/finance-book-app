import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import InvoiceFormScreen from '@/app/invoices/form'

jest.setTimeout(30000)

const mockReplace = jest.fn()
const mockBack = jest.fn()
const mockCreate = jest.fn()
const mockSaveBusiness = jest.fn()
const mockCreateClient = jest.fn()
let mockAccess = 'owner'
let mockClients: { id: string; name: string; address: string; email: string | null }[] = []

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ replace: mockReplace, back: mockBack }), useLocalSearchParams: () => ({}) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/lib/BusinessContext', () => ({ useBusiness: () => ({ business: { id: 'b1', name: 'Shop', currency: 'BDT', access: mockAccess, address: '12 Road', bankAccountName: 'Shop Ltd', bankAccountNumber: '123' } }) }))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ notify: jest.fn() }) }))
jest.mock('@/lib/api/client', () => ({ describeError: () => 'error text' }))
jest.mock('@/lib/api/settings', () => ({
  useBusinessDetail: () => ({ data: undefined, isLoading: false }),
  useUpdateBusiness: () => ({ mutateAsync: mockSaveBusiness, isPending: false }),
}))
jest.mock('@/lib/api/invoices', () => ({
  useClients: () => ({ data: mockClients, isLoading: false }),
  useInvoice: () => ({ data: undefined, isLoading: false }),
  useNextInvoiceNumber: () => ({ data: { number: '1005' }, isLoading: false }),
  useCreateInvoice: () => ({ mutateAsync: mockCreate, isPending: false }),
  useUpdateInvoice: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useCreateClient: () => ({ mutateAsync: mockCreateClient, isPending: false }),
}))

beforeEach(() => {
  mockReplace.mockReset()
  mockBack.mockReset()
  mockCreate.mockReset().mockResolvedValue({ id: 'new1' })
  mockSaveBusiness.mockReset().mockResolvedValue({})
  mockCreateClient.mockReset().mockResolvedValue({ id: 'c9', name: 'New Client', address: '9 Lane', email: null })
  mockAccess = 'owner'
  mockClients = [{ id: 'c1', name: 'Rahim Traders', address: '1 Market\nDhaka', email: null }]
})

describe('the invoice editor', () => {
  it('has a Details view and a Preview view', async () => {
    await render(<InvoiceFormScreen />)
    expect(screen.getByLabelText('invoices.formTab')).toBeTruthy()
    expect(screen.getByLabelText('invoices.previewTab')).toBeTruthy()
    expect(screen.queryByLabelText('preview.label')).toBeNull()
  })

  it('the Preview shows the invoice as typed: the business, the number, the lines and the payment details', async () => {
    await render(<InvoiceFormScreen />)
    await fireEvent.changeText(screen.getByLabelText('invoices.description'), 'Website work')
    await fireEvent.changeText(screen.getByLabelText('invoices.rate'), '250')
    await fireEvent.press(screen.getByLabelText('invoices.previewTab'))
    expect(screen.getByLabelText('preview.label')).toBeTruthy()
    expect(screen.getByText('Shop')).toBeTruthy()
    expect(screen.getByText('12 Road')).toBeTruthy()
    expect(screen.getByText('# 1005')).toBeTruthy()
    expect(screen.getByText('Website work')).toBeTruthy()
    expect(screen.getAllByText(/250/).length).toBeGreaterThan(0)
    expect(screen.getByText('preview.chooseClient')).toBeTruthy()
    expect(screen.getByText('A/c name: Shop Ltd')).toBeTruthy()
  })

  it('shows the chosen client in the Preview', async () => {
    await render(<InvoiceFormScreen />)
    await fireEvent.press(screen.getByLabelText('invoices.client'))
    await fireEvent.press(screen.getByText('Rahim Traders'))
    await fireEvent.press(screen.getByLabelText('invoices.previewTab'))
    expect(screen.getByText('Rahim Traders')).toBeTruthy()
    expect(screen.getByText('Dhaka')).toBeTruthy()
  })

  it('adds a client without leaving, and picks it', async () => {
    mockClients = []
    await render(<InvoiceFormScreen />)
    await fireEvent.press(screen.getByLabelText('invoices.addClient'))
    await fireEvent.changeText(screen.getByLabelText('clients.name'), 'New Client')
    await fireEvent.changeText(screen.getByLabelText('clients.address'), '9 Lane')
    await fireEvent.press(screen.getByLabelText('common.save'))
    await waitFor(() => expect(mockCreateClient).toHaveBeenCalledWith({ name: 'New Client', address: '9 Lane' }))
  })

  it('payment details are here, and the owner saves a change to the business with the invoice', async () => {
    await render(<InvoiceFormScreen />)
    await fireEvent.press(screen.getByLabelText('invoices.showPayment'))
    await fireEvent.changeText(screen.getByLabelText('A/c no'), '999')
    expect(screen.getByText('invoices.paymentChangedNote')).toBeTruthy()
    await fireEvent.press(screen.getByLabelText('invoices.client'))
    await fireEvent.press(screen.getByText('Rahim Traders'))
    await fireEvent.changeText(screen.getByLabelText('invoices.description'), 'Work')
    await fireEvent.changeText(screen.getByLabelText('invoices.rate'), '10')
    await fireEvent.press(screen.getByLabelText('invoices.create'))
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1))
    expect(mockSaveBusiness).toHaveBeenCalledWith(expect.objectContaining({ bankAccountNumber: '999', bankAccountName: 'Shop Ltd' }))
  })

  it('someone who is not the owner sees the details but cannot change them or the business', async () => {
    mockAccess = 'edit'
    await render(<InvoiceFormScreen />)
    await fireEvent.press(screen.getByLabelText('invoices.showPayment'))
    expect(screen.getByText('invoices.paymentViewerNote')).toBeTruthy()
    expect(screen.getByLabelText('A/c no').props.editable).toBe(false)
  })

  it('a form with a problem goes back to the Details view when saving is tried from the Preview', async () => {
    await render(<InvoiceFormScreen />)
    await fireEvent.press(screen.getByLabelText('invoices.previewTab'))
    await fireEvent.press(screen.getByLabelText('invoices.create'))
    expect(screen.queryByLabelText('preview.label')).toBeNull()
    expect(screen.getByText('invoices.clientRequired')).toBeTruthy()
    expect(mockCreate).not.toHaveBeenCalled()
  })
})
