import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { TableGrid } from '@/components/tables/TableGrid'
import type { EngineRow, EngineTable } from '@/lib/api/types'

jest.setTimeout(30000)

jest.mock('@shopify/flash-list', () => {
  const { View } = jest.requireActual('react-native')
  return {
    FlashList: ({
      data,
      renderItem,
    }: {
      data: unknown[]
      renderItem: (info: { item: unknown; index: number }) => unknown
    }) => (
      <View>
        {data.map((item, index) => (
          <View key={index}>{renderItem({ item, index }) as never}</View>
        ))}
      </View>
    ),
  }
})
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, o?: { percent?: string }) => (o?.percent ? `${key} ${o.percent}` : key) }),
}))

const table = {
  id: 't1',
  name: 'Orders',
  kind: 'TABLE',
  fields: [
    { id: 'n', name: 'Customer', type: 'TEXT', config: {} },
    { id: 'p', name: 'Price', type: 'MONEY', config: {} },
  ],
  fnRows: [],
} as unknown as EngineTable
const rows: EngineRow[] = [{ id: 'r1', number: 1, version: 1, values: { n: 'Rahim', p: 250 }, cells: {} }]

const grid = () => (
  <GestureHandlerRootView style={{ flex: 1 }}>
    <TableGrid
      table={table}
      rows={rows}
      summary={undefined}
      currency="BDT"
      onOpen={jest.fn()}
      onEnd={jest.fn()}
      refreshing={false}
      onRefresh={jest.fn()}
    />
  </GestureHandlerRootView>
)
const widthOf = (text: string) => {
  const node = screen.getByText(text)
  // the cell is the text's parent view, whose width is the column width
  return StyleSheet.flatten(node.parent?.props.style).width as number
}

beforeEach(async () => {
  await AsyncStorage.clear()
})

describe('the table grid zoom', () => {
  it('starts at 100 % and shows the cells', async () => {
    await render(grid())
    expect(screen.getByText('100%')).toBeTruthy()
    expect(screen.getByText('Rahim')).toBeTruthy()
    expect(widthOf('Customer')).toBe(180)
  })

  it('zoom in makes the columns wider, zoom out narrower, and remembers the choice', async () => {
    await render(grid())
    await fireEvent.press(screen.getByLabelText('zoom.in'))
    expect(screen.getByText('125%')).toBeTruthy()
    expect(widthOf('Customer')).toBe(225)
    await fireEvent.press(screen.getByLabelText('zoom.out'))
    await fireEvent.press(screen.getByLabelText('zoom.out'))
    expect(screen.getByText('80%')).toBeTruthy()
    expect(widthOf('Customer')).toBe(144)
    await waitFor(async () => expect(await AsyncStorage.getItem('grid-zoom')).toBe('0.8'))
  })

  it('opens at the zoom saved last time', async () => {
    await AsyncStorage.setItem('grid-zoom', '1.5')
    await render(grid())
    expect(await screen.findByText('150%')).toBeTruthy()
    expect(widthOf('Customer')).toBe(270)
  })

  it('cannot zoom past the limits', async () => {
    await AsyncStorage.setItem('grid-zoom', '2.5')
    await render(grid())
    await screen.findByText('250%')
    const zoomIn = screen.getByLabelText('zoom.in')
    expect(zoomIn.props.accessibilityState.disabled).toBe(true)
  })
})
