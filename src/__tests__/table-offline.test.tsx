import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import TableScreen from '@/app/table/[id]/index'

jest.setTimeout(30000)

let mockOnline = true
let mockMain: { data: unknown; error: unknown; isLoading: boolean } = { data: undefined, error: null, isLoading: false }
let mockWhole: { data: unknown } = { data: undefined }
let mockWidth = 400

jest.mock('@/components/tables/FilterSheet', () => ({ FilterSheet: () => null, filterText: () => '' }))
jest.mock('@/components/tables/TableEditSheet', () => ({ TableEditSheet: () => null }))
jest.mock('@/components/PostingLine', () => ({ PostingLine: () => null }))
jest.mock('@/components/SwipeRow', () => ({ SwipeRow: ({ children }: { children: unknown }) => children }))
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
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 't1' }),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: { id: 'b1', name: 'Shop', currency: 'BDT', access: 'owner' } }),
}))
jest.mock('@/components/Undo', () => ({
  useUndo: () => ({ hidden: new Set(), deleteWithUndo: jest.fn(), notify: jest.fn() }),
}))
jest.mock('@/lib/offline/OfflineProvider', () => ({
  useOffline: () => ({ items: [], online: mockOnline, waiting: 0, failed: 0, sending: false, flushNow: jest.fn() }),
}))
jest.mock('@/lib/api/client', () => ({ describeError: () => 'error text', ApiError: class extends Error {} }))
jest.mock('@/lib/api/tables', () => ({
  useTables: () => ({
    isLoading: false,
    data: [
      {
        id: 't1',
        name: 'Shop items',
        kind: 'TABLE',
        canEdit: true,
        views: [],
        fnRows: [],
        fields: [
          { id: 'n', name: 'Item', type: 'TEXT', config: {} },
          { id: 'p', name: 'Price', type: 'MONEY', config: {} },
        ],
      },
    ],
  }),
  useDeleteRow: () => ({ mutateAsync: jest.fn() }),
  useBulkDeleteRows: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useBulkUpdateRows: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useDuplicateTable: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useTableSummary: () => ({ data: undefined }),
  useTableRows: (_b: unknown, _t: unknown, _q: unknown, enabled = true) => {
    const base = {
      fetchNextPage: jest.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      refetch: jest.fn(),
      isRefetching: false,
    }
    return enabled ? { ...base, ...mockMain } : { ...base, ...mockWhole, error: null, isLoading: false }
  },
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <GestureHandlerRootView style={{ flex: 1 }}>{children}</GestureHandlerRootView>
)
const row = (id: string, number: number, item: string, price: number) => ({
  id,
  number,
  version: 1,
  values: { n: item, p: price },
  cells: {},
})
const copy = {
  pages: [
    {
      total: 3,
      offset: 0,
      rows: [row('r1', 1, 'Blue shirt', 500), row('r2', 2, 'Red scarf', 250), row('r3', 3, 'Green cap', 150)],
    },
  ],
  pageParams: [0],
}

beforeEach(() => {
  mockOnline = true
  mockMain = { data: undefined, error: null, isLoading: false }
  mockWhole = { data: undefined }
  mockWidth = 400
})

describe('a table with no connection', () => {
  it('shows the phone copy of the whole table, and says so', async () => {
    mockOnline = false
    mockWhole = { data: copy }
    await render(<TableScreen />, { wrapper })
    expect(screen.getByText('offline.fromCopy')).toBeTruthy()
    expect(screen.getByText('Blue shirt')).toBeTruthy()
    expect(screen.getByText('Green cap')).toBeTruthy()
  })

  it('answers a search from the copy', async () => {
    mockOnline = false
    mockWhole = { data: copy }
    await render(<TableScreen />, { wrapper })
    await fireEvent.changeText(screen.getByLabelText('common.search'), 'scarf')
    await waitFor(() => expect(screen.queryByText('Blue shirt')).toBeNull())
    expect(screen.getByText('Red scarf')).toBeTruthy()
  })

  it('uses the copy when the server cannot be reached, too', async () => {
    mockMain = { data: undefined, error: new Error('network'), isLoading: false }
    mockWhole = { data: copy }
    await render(<TableScreen />, { wrapper })
    expect(screen.getByText('Blue shirt')).toBeTruthy()
  })

  it('on a wide screen draws the same copy as a grid', async () => {
    mockOnline = false
    mockWidth = 900
    mockWhole = { data: copy }
    await render(<TableScreen />, { wrapper })
    expect(screen.getByText('Red scarf')).toBeTruthy()
  })

  it('does not show the copy when the server answered', async () => {
    mockMain = {
      data: { pages: [{ total: 1, offset: 0, rows: [row('n1', 1, 'Fresh row', 10)] }], pageParams: [0] },
      error: null,
      isLoading: false,
    }
    mockWhole = { data: copy }
    await render(<TableScreen />, { wrapper })
    expect(screen.queryByText('offline.fromCopy')).toBeNull()
    expect(screen.getByText('Fresh row')).toBeTruthy()
    expect(screen.queryByText('Blue shirt')).toBeNull()
  })

  it('shows the error when there is neither an answer nor a copy', async () => {
    mockMain = { data: undefined, error: new Error('network'), isLoading: false }
    await render(<TableScreen />, { wrapper })
    expect(screen.getByText('error text')).toBeTruthy()
  })
})
