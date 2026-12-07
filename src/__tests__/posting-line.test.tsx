import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { PostingLine } from '@/components/PostingLine'
import type { EngineRow, EngineTable } from '@/lib/api/types'

const mockMutateAsync = jest.fn().mockResolvedValue({ updated: 2 })
const mockPreview = jest.fn()
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key) }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('@/components/Undo', () => ({ useUndo: () => ({ hidden: new Set(), deleteWithUndo: jest.fn(), notify: jest.fn() }) }))
jest.mock('@/lib/api/tables', () => ({
  previewRule: (...args: unknown[]) => mockPreview(...args),
  useBulkUpdateRows: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}))

const field = (id: string, type: string, position: number) => ({ id, name: id === 'on' ? 'Delivered on' : id === 'od' ? 'Order date' : id, type, config: {}, position, locked: false })
const table = {
  id: 't1',
  fields: [field('od', 'DATE', 1), field('on', 'DATE', 2), field('amt', 'MONEY', 3)],
  rules: [{ id: 'r1', enabled: true, config: { amountFieldId: 'amt', dateFieldId: 'on', direction: 'IN', conditions: [], category: '', description: '' } }],
} as unknown as EngineTable
const row = (id: string, od: string): EngineRow => ({ id, number: 1, version: 2, values: { od }, cells: {} })

async function show(rows: EngineRow[] = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return await render(
    <QueryClientProvider client={client}>
      <PostingLine businessId="b1" table={table} currency="BDT" rows={rows} canEdit />
    </QueryClientProvider>,
  )
}

describe('PostingLine', () => {
  beforeEach(() => {
    mockMutateAsync.mockClear()
    mockPreview.mockReset()
  })

  it('says what the sheet adds to the Cash book when every matching row can post', async () => {
    mockPreview.mockResolvedValue({ posting: 3, of: 3, total: 5630, blocked: 0, blockedRows: [] })
    await show()
    expect(await screen.findByText(/postline\.addsIn/)).toBeTruthy()
    expect(screen.queryByText('postline.show')).toBeNull()
  })

  it('names the rows that cannot post, lists them and fills the missing dates in one tap', async () => {
    mockPreview.mockResolvedValue({
      posting: 1,
      of: 3,
      total: 1860,
      blocked: 2,
      blockedRows: [
        { rowId: 'a', number: 1, label: 'ORD-0004', reason: 'date', amount: 3160 },
        { rowId: 'b', number: 2, label: 'ORD-0006', reason: 'date', amount: 2810 },
      ],
    })
    await show([row('a', '2026-10-12'), row('b', '2026-10-18')])
    fireEvent.press(await screen.findByText('postline.show'))
    expect(await screen.findByText('ORD-0004')).toBeTruthy()
    fireEvent.press(screen.getByText(/postline\.fix/))
    await waitFor(() =>
      expect(mockMutateAsync).toHaveBeenCalledWith([
        { id: 'a', values: { on: '2026-10-12' }, version: 2 },
        { id: 'b', values: { on: '2026-10-18' }, version: 2 },
      ]),
    )
  })

  it('shows nothing for a sheet that does not post', async () => {
    const client = new QueryClient()
    await render(
      <QueryClientProvider client={client}>
        <PostingLine businessId="b1" table={{ ...table, rules: [] } as unknown as EngineTable} currency="BDT" rows={[]} canEdit />
      </QueryClientProvider>,
    )
    expect(screen.toJSON()).toBeNull()
  })
})
