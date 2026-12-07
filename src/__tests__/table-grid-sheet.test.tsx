import { fireEvent, render, screen } from '@testing-library/react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { MIN_ROWS, TableGrid } from '@/components/tables/TableGrid'
import type { EngineRow, EngineSummary, EngineTable } from '@/lib/api/types'

jest.setTimeout(30000)

// FlashList is an ES module that Jest does not load; a plain list shows the same rows, and the footer
jest.mock('@shopify/flash-list', () => {
  const { View } = jest.requireActual('react-native')
  return {
    FlashList: ({ data, renderItem, ListFooterComponent }: { data: unknown[]; renderItem: (info: { item: unknown; index: number }) => unknown; ListFooterComponent?: unknown }) => (
      <View>
        {data.map((item, index) => (
          <View key={index}>{renderItem({ item, index }) as never}</View>
        ))}
        {ListFooterComponent as never}
      </View>
    ),
  }
})
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const field = (id: string, name: string, type: string) => ({ id, name, type, config: {} })
const table = (fields: ReturnType<typeof field>[], fnRows: unknown[] = []) => ({ id: 't1', name: 'Orders', kind: 'TABLE', fields, fnRows }) as unknown as EngineTable
const row = (n: number, values: Record<string, unknown>): EngineRow => ({ id: `r${n}`, number: n, version: 1, values, cells: {} })

const named = table([field('c', 'Customer', 'TEXT'), field('p', 'Price', 'MONEY'), field('q', 'Qty', 'NUMBER')])
const blank = table([field('a', 'Column 1', 'TEXT'), field('b', 'Column 2', 'TEXT')])

function draw(t: EngineTable, rows: EngineRow[], extra: Partial<React.ComponentProps<typeof TableGrid>> = {}, summary?: EngineSummary) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TableGrid table={t} rows={rows} summary={summary} currency="BDT" onOpen={jest.fn()} onEnd={jest.fn()} refreshing={false} onRefresh={jest.fn()} {...extra} />
    </GestureHandlerRootView>,
  )
}

describe('the sheet grid', () => {
  it('has the column letters A, B, C over the names', async () => {
    await draw(named, [row(1, { c: 'Rahim', p: 250, q: 2 })])
    expect(screen.getByText('A', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText('B', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText('C', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText('Customer')).toBeTruthy()
  })

  it('shows a faint Name instead of Column 1, Column 2 on a new sheet', async () => {
    await draw(blank, [])
    expect(screen.queryByText('Column 1')).toBeNull()
    expect(screen.queryByText('Column 2')).toBeNull()
    expect(screen.getAllByText('tablex.nameHint')).toHaveLength(2)
  })

  it('draws empty rows under the data, numbered on, until there are enough', async () => {
    await draw(named, [row(1, { c: 'Rahim' }), row(2, { c: 'Karim' })])
    // two real rows, then the numbers of the empty ones: 3 up to the minimum
    expect(screen.getByText('3')).toBeTruthy()
    expect(screen.getByText(String(MIN_ROWS))).toBeTruthy()
    expect(screen.queryByText(String(MIN_ROWS + 1))).toBeNull()
  })

  it('a click on an empty row starts a new row, when that is allowed', async () => {
    const onAdd = jest.fn()
    await draw(blank, [], { onAdd })
    await fireEvent.press(screen.getByText('5'))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('shows the summary row pinned under the sheet, with its numbers', async () => {
    const summary = { rows: [{ id: 'fn1', label: 'Total', cells: { p: { v: 750 }, q: { v: 77 } } }] } as unknown as EngineSummary
    await draw(table(named.fields, [{ id: 'fn1' }]), [row(1, { c: 'Rahim', p: 250 })], { onSummary: jest.fn() }, summary)
    expect(screen.getByText('Total')).toBeTruthy()
    expect(screen.getByText('Σ')).toBeTruthy()
    expect(screen.getByText('77')).toBeTruthy()
  })

  it('has a visible button to add a summary row, which goes to the editor', async () => {
    const onSummary = jest.fn()
    await draw(blank, [], { onSummary })
    await fireEvent.press(screen.getByLabelText('tablex.addSummary'))
    expect(onSummary).toHaveBeenCalledTimes(1)
  })

  it('says change instead of add once a summary row exists', async () => {
    await draw(table(named.fields, [{ id: 'fn1' }]), [], { onSummary: jest.fn() })
    expect(screen.getByLabelText('tablex.changeSummary')).toBeTruthy()
  })

  it('someone who may not change the design gets no summary button', async () => {
    await draw(blank, [])
    expect(screen.queryByLabelText('tablex.addSummary')).toBeNull()
  })
})
