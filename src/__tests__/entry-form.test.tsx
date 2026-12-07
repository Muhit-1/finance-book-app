import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { EntryForm } from '@/components/EntryForm'
import { ApiError } from '@/lib/api/client'
import { scanInvoice } from '@/lib/api/entries'
import { prepareShared } from '@/lib/pick'

jest.setTimeout(30000)

const mockSubmit = jest.fn()
const mockBack = jest.fn()
const mockNotify = jest.fn()
let mockParams: Record<string, string> = {}

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: { id: 'b1', name: 'Shop', currency: 'BDT', access: 'owner' } }),
}))
jest.mock('@/lib/api/hooks', () => ({
  useHome: () => ({ data: { accounts: [{ id: 'acc1', name: 'General account' }] } }),
  useCategories: () => ({
    data: [
      { id: 'c-out', name: 'Transport', type: 'EXPENSE', isSystem: false },
      { id: 'c-in', name: 'Sales', type: 'INCOME', isSystem: false },
      { id: 'c-sys', name: 'Costs (auto)', type: 'EXPENSE', isSystem: true },
    ],
  }),
}))
jest.mock('@/lib/api/entries', () => ({ useUploadReceipt: () => ({ mutateAsync: jest.fn() }), scanInvoice: jest.fn() }))
jest.mock('@/lib/offline/OfflineProvider', () => ({ useOffline: () => ({ submit: mockSubmit, online: true }) }))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ notify: mockNotify }) }))
jest.mock('@/lib/pick', () => ({
  takePhoto: jest.fn(),
  chooseImage: jest.fn(),
  choosePdf: jest.fn(),
  prepareShared: jest.fn(),
}))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { language: 'en' } }))

beforeEach(() => {
  mockSubmit.mockReset().mockResolvedValue({ queued: false, result: { id: 'new1' } })
  mockBack.mockReset()
  mockNotify.mockReset()
  mockParams = {}
  jest.mocked(prepareShared).mockReset()
  jest.mocked(scanInvoice).mockReset()
})

describe('the entry form', () => {
  it('does not send without a valid amount, and says why', async () => {
    await render(<EntryForm />)
    await fireEvent.press(screen.getByText('entry.save'))
    expect(screen.getByText('entry.amountInvalid')).toBeTruthy()
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '12.345')
    await fireEvent.press(screen.getByText('entry.save'))
    expect(mockSubmit).not.toHaveBeenCalled()
  })

  it('sends the typed amount as a number with the day and the cash book, tells the person and closes', async () => {
    await render(<EntryForm />)
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '1,234.5')
    await fireEvent.changeText(screen.getByLabelText('entry.description (common.optional)'), '  Rickshaw  ')
    await fireEvent.press(screen.getByText('Transport'))
    await fireEvent.press(screen.getByText('entry.save'))
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1))
    const op = mockSubmit.mock.calls[0][0]
    expect(op).toMatchObject({
      kind: 'entry.create',
      businessId: 'b1',
      body: { accountId: 'acc1', type: 'EXPENSE', amount: 1234.5, categoryId: 'c-out', memo: 'Rickshaw' },
    })
    expect(op.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(op.body.counterparty).toBeUndefined()
    await waitFor(() => expect(mockBack).toHaveBeenCalled())
    expect(mockNotify).toHaveBeenCalledWith('entry.saved')
  })

  it('says it is saved on the phone when there is no connection', async () => {
    mockSubmit.mockResolvedValue({ queued: true })
    await render(<EntryForm />)
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '50')
    await fireEvent.press(screen.getByText('entry.save'))
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('entry.queued'))
    expect(mockBack).toHaveBeenCalled()
  })

  it('offers only the categories of the chosen type, never the automatic ones, and forgets the choice when the type changes', async () => {
    await render(<EntryForm />)
    expect(screen.getByText('Transport')).toBeTruthy()
    expect(screen.queryByText('Sales')).toBeNull()
    expect(screen.queryByText('Costs (auto)')).toBeNull()
    await fireEvent.press(screen.getByText('Transport'))
    await fireEvent.press(screen.getByText('cashbook.income'))
    expect(screen.getByText('Sales')).toBeTruthy()
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '50')
    await fireEvent.press(screen.getByText('entry.save'))
    await waitFor(() => expect(mockSubmit).toHaveBeenCalled())
    const body = mockSubmit.mock.calls[0][0].body
    expect(body).toMatchObject({ type: 'INCOME', amount: 50 })
    expect(body.categoryId).toBeUndefined()
  })

  it('refuses a date that is not a day, without sending', async () => {
    await render(<EntryForm />)
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '5')
    await fireEvent.changeText(screen.getByLabelText('entry.date'), '2026-02-30')
    expect(screen.getByText('entry.dateInvalid')).toBeTruthy()
    await fireEvent.press(screen.getByText('entry.save'))
    expect(mockSubmit).not.toHaveBeenCalled()
  })

  it('stays open and shows the server words when it refuses (for example the books are closed)', async () => {
    mockSubmit.mockRejectedValue(
      new ApiError(
        'The books are closed before 1 Oct 2026. The owner can change the lock date in Settings.',
        409,
        'conflict',
      ),
    )
    await render(<EntryForm />)
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '5')
    await fireEvent.press(screen.getByText('entry.save'))
    expect(await screen.findByText(/The books are closed before 1 Oct 2026/)).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('works an amount out from named boxes, shows it, and sends the boxes and never an amount', async () => {
    await render(<EntryForm />)
    await fireEvent.press(screen.getByLabelText('entry.amountType'))
    await fireEvent.press(await screen.findByText('calc.type_MULTIPLY'))
    await fireEvent.changeText(screen.getByLabelText('calc.quantity'), '1,000')
    await fireEvent.changeText(screen.getByLabelText('calc.unitPrice'), '5')
    expect(await screen.findByText('1,000 × 5 = 5,000.00')).toBeTruthy()
    await fireEvent.press(screen.getByText('entry.save'))
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1))
    const body = mockSubmit.mock.calls[0][0].body
    expect(body).toMatchObject({ amountType: 'MULTIPLY', amountInputs: [1000, 5] })
    expect(body.amount).toBeUndefined()
  })

  it('says what is wrong with a calculation', async () => {
    await render(<EntryForm />)
    await fireEvent.press(screen.getByLabelText('entry.amountType'))
    await fireEvent.press(await screen.findByText('calc.type_SPLIT'))
    await fireEvent.changeText(screen.getByLabelText('calc.total'), '100')
    await fireEvent.changeText(screen.getByLabelText('calc.people'), '0')
    expect(await screen.findByText('calc.zero_people')).toBeTruthy()
    await fireEvent.press(screen.getByText('entry.save'))
    expect(mockSubmit).not.toHaveBeenCalled()
  })

  it('opens a saved entry for change and sends the change to that entry', async () => {
    const entry = {
      id: 't9',
      accountId: 'acc1',
      date: '2026-10-20T00:00:00.000Z',
      memo: 'Rent',
      counterparty: null,
      amount: 500,
      type: 'EXPENSE' as const,
      category: { id: 'c-out', name: 'Transport' },
      amountType: null,
      amountInputs: null,
      proofUrl: null,
    }
    await render(<EntryForm initial={entry} />)
    expect(screen.getByLabelText('entry.amount').props.value).toBe('500')
    await fireEvent.changeText(screen.getByLabelText('entry.amount'), '650')
    await fireEvent.press(screen.getByText('entry.saveChanges'))
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1))
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      kind: 'entry.update',
      businessId: 'b1',
      id: 't9',
      body: { amount: 650, memo: 'Rent', categoryId: 'c-out' },
    })
    expect(mockNotify).toHaveBeenCalledWith('entry.updated')
  })

  describe('a file shared from another app', () => {
    const shared = { sharedUri: 'content://gallery/receipt', sharedName: 'receipt.jpg', sharedMime: 'image/jpeg' }

    it('is attached as the receipt, and nothing is read from it unless asked', async () => {
      mockParams = shared
      jest
        .mocked(prepareShared)
        .mockResolvedValue({ uri: 'file:///cache/r.jpg', name: 'receipt-2026-10-26.jpg', type: 'image/jpeg' })
      await render(<EntryForm />)
      expect(await screen.findByText('receipt-2026-10-26.jpg')).toBeTruthy()
      expect(prepareShared).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'image', uri: 'content://gallery/receipt' }),
      )
      expect(scanInvoice).not.toHaveBeenCalled()
    })

    it('is read as an invoice when that was chosen, and fills in the amount and the name for the person to check', async () => {
      mockParams = { ...shared, sharedName: 'inv.pdf', sharedMime: 'application/pdf', scan: '1' }
      jest
        .mocked(prepareShared)
        .mockResolvedValue({ uri: 'file:///cache/inv.pdf', name: 'inv.pdf', type: 'application/pdf' })
      jest
        .mocked(scanInvoice)
        .mockResolvedValue({ amount: 1500, date: '2026-10-02', counterparty: 'Rahim Traders' } as never)
      await render(<EntryForm />)
      await waitFor(() => expect(screen.getByDisplayValue('1500.00')).toBeTruthy())
      expect(screen.getByDisplayValue('Rahim Traders')).toBeTruthy()
      expect(scanInvoice).toHaveBeenCalledTimes(1)
      expect(screen.getByText('entry.scanDone')).toBeTruthy()
    })

    it('says so when the file cannot be prepared', async () => {
      mockParams = shared
      jest.mocked(prepareShared).mockRejectedValue(new Error('unreadable'))
      await render(<EntryForm />)
      expect(await screen.findByText('entry.pickFailed')).toBeTruthy()
    })

    it('ignores a file this app cannot use', async () => {
      mockParams = { sharedUri: 'file:///a.mp4', sharedName: 'a.mp4', sharedMime: 'video/mp4' }
      await render(<EntryForm />)
      await new Promise((r) => setTimeout(r, 20))
      expect(prepareShared).not.toHaveBeenCalled()
    })
  })
})
