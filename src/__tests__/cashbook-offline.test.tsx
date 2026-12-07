import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import Cashbook from '@/app/(tabs)/cashbook'
import { offlineEntriesKey } from '@/lib/offline/copy'

jest.setTimeout(30000)

// FlashList is an ES module that Jest does not load; a plain list shows the same rows for these tests
jest.mock('@shopify/flash-list', () => {
  const { View } = jest.requireActual('react-native')
  return {
    FlashList: ({
      data,
      renderItem,
      ListEmptyComponent,
    }: {
      data: unknown[]
      renderItem: (info: { item: unknown; index: number }) => unknown
      ListEmptyComponent?: unknown
    }) => (
      <View>
        {data.length === 0
          ? ListEmptyComponent
          : data.map((item, index) => <View key={index}>{renderItem({ item, index }) as never}</View>)}
      </View>
    ),
  }
})

let mockOnline = true
let mockBook: { data: unknown; error: unknown; isLoading: boolean } = { data: undefined, error: null, isLoading: false }

jest.mock('@/components/SwipeRow', () => ({ SwipeRow: ({ children }: { children: unknown }) => children }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: { id: 'b1', name: 'Shop', currency: 'BDT', access: 'owner' } }),
}))
jest.mock('@/components/Undo', () => ({
  useUndo: () => ({ hidden: new Set(), deleteWithUndo: jest.fn(), notify: jest.fn() }),
}))
jest.mock('@/lib/api/tables', () => ({ useTables: () => ({ data: undefined }) }))
jest.mock('@/lib/api/entries', () => ({ useDeleteEntry: () => ({ mutateAsync: jest.fn() }) }))
jest.mock('@/lib/api/hooks', () => ({
  useHome: () => ({ data: { accounts: [{ id: 'a1', name: 'Cash' }] } }),
  useCashbook: () => ({
    ...mockBook,
    fetchNextPage: jest.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    refetch: jest.fn(),
    isRefetching: false,
  }),
}))
jest.mock('@/lib/offline/OfflineProvider', () => ({
  useOffline: () => ({ items: [], online: mockOnline, waiting: 0, failed: 0, sending: false, flushNow: jest.fn() }),
}))
jest.mock('@/lib/api/client', () => ({
  api: { get: jest.fn() },
  describeError: () => 'error text',
  ApiError: class extends Error {},
}))

const entry = (id: string, memo: string, type: 'INCOME' | 'EXPENSE' = 'EXPENSE') => ({
  id,
  accountId: 'a1',
  date: '2026-10-05T00:00:00.000Z',
  memo,
  counterparty: null,
  amount: 100,
  type,
  category: null,
})

function withCopy(entries: ReturnType<typeof entry>[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  client.setQueryData(offlineEntriesKey('b1'), {
    pages: [{ items: entries, total: entries.length, nextCursor: null }],
    pageParams: [''],
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return Wrapper
}

beforeEach(() => {
  mockOnline = true
  mockBook = { data: undefined, error: null, isLoading: false }
})

describe('the Cash book with no connection', () => {
  const entries = [entry('e1', 'Packaging boxes'), entry('e2', 'Shop rent'), entry('e3', 'Sale of shirts', 'INCOME')]

  it('shows the phone copy, and says so, when there is no connection and nothing else to show', async () => {
    mockOnline = false
    await render(<Cashbook />, { wrapper: withCopy(entries) })
    expect(screen.getByText('offline.fromCopy')).toBeTruthy()
    expect(screen.getByText('Packaging boxes')).toBeTruthy()
    expect(screen.getByText('Shop rent')).toBeTruthy()
  })

  it('answers a search from the copy', async () => {
    mockOnline = false
    await render(<Cashbook />, { wrapper: withCopy(entries) })
    await fireEvent.changeText(screen.getByLabelText('common.search'), 'rent')
    // the search waits a moment after typing
    await waitFor(() => expect(screen.queryByText('Packaging boxes')).toBeNull())
    expect(screen.getByText('Shop rent')).toBeTruthy()
  })

  it('narrows to money in from the copy', async () => {
    mockOnline = false
    await render(<Cashbook />, { wrapper: withCopy(entries) })
    // the kind of money is chosen in the Filter panel
    await fireEvent.press(screen.getByLabelText('cashbook.filter'))
    await fireEvent.press(screen.getAllByText('cashbook.income').at(-1) as never)
    expect(await screen.findByText('Sale of shirts')).toBeTruthy()
    expect(screen.queryByText('Shop rent')).toBeNull()
  })

  it('uses the copy too when the server cannot be reached while the phone thinks it is online', async () => {
    mockBook = { data: undefined, error: new Error('network'), isLoading: false }
    await render(<Cashbook />, { wrapper: withCopy(entries) })
    expect(screen.getByText('offline.fromCopy')).toBeTruthy()
    expect(screen.getByText('Packaging boxes')).toBeTruthy()
  })

  it('shows the real list, not the copy, when there is a connection and an answer', async () => {
    mockBook = {
      data: {
        pages: [{ items: [entry('n1', 'Fresh from the server')], total: 1, nextCursor: null }],
        pageParams: [''],
      },
      error: null,
      isLoading: false,
    }
    await render(<Cashbook />, { wrapper: withCopy(entries) })
    expect(screen.queryByText('offline.fromCopy')).toBeNull()
    expect(screen.getByText('Fresh from the server')).toBeTruthy()
    expect(screen.queryByText('Shop rent')).toBeNull()
  })

  it('shows the error, not an empty list, when there is neither an answer nor a copy', async () => {
    mockBook = { data: undefined, error: new Error('network'), isLoading: false }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    await render(<Cashbook />, {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    expect(screen.getByText('error text')).toBeTruthy()
  })
})
