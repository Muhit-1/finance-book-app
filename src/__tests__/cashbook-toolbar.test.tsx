import { fireEvent, render, screen } from '@testing-library/react-native'
import { CashbookToolbar } from '@/components/CashbookToolbar'

jest.setTimeout(30000)

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const accounts = [
  { id: 'a1', name: 'Cash' },
  { id: 'a2', name: 'Bank' },
]
const base = {
  businessId: 'b1',
  access: 'owner' as const,
  currency: 'BDT',
  q: '',
  onSearch: jest.fn(),
  filter: { type: undefined, accountId: undefined },
  onFilter: jest.fn(),
  accounts,
  totals: { moneyIn: 11450, moneyOut: 20920, balance: -9470 },
  tables: [
    { kind: 'LEDGER', rowCount: 6 },
    { kind: 'TABLE', rowCount: 0 },
  ],
}

beforeEach(() => {
  mockPush.mockReset()
  base.onSearch.mockReset()
  base.onFilter.mockReset()
})

describe('the Cash book toolbar', () => {
  it('is one line of search, Filter and More, with the numbers under it and nothing else', async () => {
    await render(<CashbookToolbar {...base} />)
    expect(screen.getByLabelText('common.search')).toBeTruthy()
    expect(screen.getByLabelText('cashbook.filter')).toBeTruthy()
    expect(screen.getByLabelText('cashbook.more')).toBeTruthy()
    // the chips that used to sit on the page are inside the Filter panel now
    expect(screen.queryByText('cashbook.income')).toBeNull()
    expect(screen.getByText(/cashbook.balance/)).toBeTruthy()
  })

  it('passes what is typed in the search box on', async () => {
    await render(<CashbookToolbar {...base} />)
    await fireEvent.changeText(screen.getByLabelText('common.search'), 'rent')
    expect(base.onSearch).toHaveBeenCalledWith('rent')
  })

  it('chooses the kind of money and the cash book in the Filter panel', async () => {
    await render(<CashbookToolbar {...base} />)
    await fireEvent.press(screen.getByLabelText('cashbook.filter'))
    await fireEvent.press(screen.getByText('cashbook.expense'))
    expect(base.onFilter).toHaveBeenLastCalledWith({ type: 'EXPENSE', accountId: undefined })
    await fireEvent.press(screen.getByText('Bank'))
    expect(base.onFilter).toHaveBeenLastCalledWith({ type: undefined, accountId: 'a2' })
  })

  it('shows how many filters are on, says which, and clears them in one tap', async () => {
    await render(<CashbookToolbar {...base} filter={{ type: 'INCOME', accountId: 'a1' }} />)
    expect(screen.getByLabelText('cashbook.filter (2)')).toBeTruthy()
    expect(screen.getByText('cashbook.income · Cash')).toBeTruthy()
    await fireEvent.press(screen.getByText('cashbook.clearFilters'))
    expect(base.onFilter).toHaveBeenCalledWith({ type: undefined, accountId: undefined })
  })

  it('has the rarer things in More: categories, cash books, import and export', async () => {
    await render(<CashbookToolbar {...base} />)
    await fireEvent.press(screen.getByLabelText('cashbook.more'))
    await fireEvent.press(screen.getByLabelText('cashbook.importFile'))
    expect(mockPush).toHaveBeenCalledWith('/import/cashbook')
    await fireEvent.press(screen.getByLabelText('cashbook.more'))
    await fireEvent.press(screen.getByLabelText('cashbook.exportData'))
    expect(mockPush).toHaveBeenCalledWith('/export')
  })

  it('a person who can only look is not offered the import', async () => {
    await render(<CashbookToolbar {...base} access="view" />)
    await fireEvent.press(screen.getByLabelText('cashbook.more'))
    expect(screen.queryByLabelText('cashbook.importFile')).toBeNull()
    expect(screen.getByLabelText('cashbook.exportData')).toBeTruthy()
  })

  it('only a business nobody has touched gets the one-line offer to bring a sheet in', async () => {
    const fresh = await render(<CashbookToolbar {...base} tables={[{ kind: 'LEDGER', rowCount: 0 }, { kind: 'TABLE', rowCount: 0 }]} />)
    expect(await screen.findByText('start.strip')).toBeTruthy()
    fresh.unmount()
    await render(<CashbookToolbar {...base} />)
    expect(screen.queryByText('start.strip')).toBeNull()
  })
})
