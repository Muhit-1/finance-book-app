import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import Connections from '@/app/connections'
import type { EngineTable } from '@/lib/api/types'
import { BOX_H, BOX_W, buildMap } from '@/lib/connections'
import { fitView } from '@/lib/connections-view'

jest.setTimeout(30000)

const BEGAN = 2
const ACTIVE = 4
const END = 5
const mockPush = jest.fn()
const mockNavigate = jest.fn()

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: mockPush, navigate: mockNavigate }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: { percent?: string }) => (o?.percent ? `${key} ${o.percent}` : key) }) }))
jest.mock('react-native-svg', () => {
  const { View, Text } = jest.requireActual('react-native')
  const Box = ({ children }: { children?: unknown }) => <View>{children as never}</View>
  const Words = ({ children }: { children?: unknown }) => <Text>{children as never}</Text>
  return { __esModule: true, default: Box, G: Box, Line: Box, Polygon: Box, Text: Words }
})
jest.mock('@/lib/BusinessContext', () => ({ useBusiness: () => ({ business: { id: 'b1', name: 'Shop' } }) }))
const mockTables = [
  { id: 'L', name: 'Cash book', kind: 'LEDGER', color: null, rowCount: 0, fields: [], rules: [] },
  { id: 't1', name: 'Orders', kind: 'TABLE', color: null, rowCount: 3, fields: [{ id: 'f1', name: 'Customer', type: 'TEXT', config: {} }], rules: [] },
] as unknown as EngineTable[]
jest.mock('@/lib/api/tables', () => ({ useTables: () => ({ isLoading: false, data: mockTables }) }))

// where a box is on the 400 x 600 canvas once everything is fitted in: the middle of the box
function centreOf(id: string) {
  const map = buildMap(mockTables)
  const view = fitView(map.nodes, 400, 600)
  const n = map.nodes.find((x) => x.id === id)!
  return { x: (n.x + BOX_W / 2) * view.z + view.x, y: (n.y + BOX_H / 2) * view.z + view.y, z: view.z }
}

async function show() {
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Connections />
    </GestureHandlerRootView>,
  )
  const canvas = screen.getByLabelText('connections.canvasLabel')
  await fireEvent(canvas, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 600 } } })
  // the saved places are read from the phone, then everything is shown
  await waitFor(() => expect(screen.getByText('Orders')).toBeTruthy())
}

// where a box is drawn, from the style of the box around its name
const leftOf = (name: string) => {
  let node = screen.getByText(name).parent
  while (node) {
    const left = StyleSheet.flatten(node.props.style)?.left
    if (typeof left === 'number') return left
    node = node.parent
  }
  throw new Error(`no box around ${name}`)
}

async function fire(id: string, events: object[]) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(id), events as never)
  })
}

beforeEach(async () => {
  await AsyncStorage.clear()
  mockPush.mockReset()
  mockNavigate.mockReset()
})

describe('the Connections canvas', () => {
  it('shows every sheet as a small box, with the zoom controls and the list', async () => {
    await show()
    expect(screen.getByText('Cash book')).toBeTruthy()
    expect(screen.getByText('Orders')).toBeTruthy()
    expect(screen.getByLabelText('connections.zoomIn')).toBeTruthy()
    expect(screen.getByLabelText('connections.zoomOut')).toBeTruthy()
    expect(screen.getByText('connections.fit')).toBeTruthy()
    expect(screen.getByText('connections.list')).toBeTruthy()
  })

  it('the buttons zoom in and out, and Fit shows everything again', async () => {
    await show()
    const before = screen.getByLabelText(/zoom\.level/).props.accessibilityLabel as string
    await fireEvent.press(screen.getByLabelText('connections.zoomIn'))
    expect(screen.getByLabelText(/zoom\.level/).props.accessibilityLabel).not.toBe(before)
    await fireEvent.press(screen.getByText('connections.fit'))
    expect(screen.getByLabelText(/zoom\.level/).props.accessibilityLabel).toBe(before)
  })

  it('stops at the smallest and the biggest', async () => {
    await show()
    for (let i = 0; i < 30; i++) await fireEvent.press(screen.getByLabelText('connections.zoomIn'))
    expect(screen.getByLabelText('connections.zoomIn').props.accessibilityState.disabled).toBe(true)
    for (let i = 0; i < 60; i++) await fireEvent.press(screen.getByLabelText('connections.zoomOut'))
    expect(screen.getByLabelText('connections.zoomOut').props.accessibilityState.disabled).toBe(true)
  })

  it('a pinch zooms', async () => {
    await show()
    const before = screen.getByLabelText(/zoom\.level/).props.accessibilityLabel as string
    await fire('connections-pinch', [{ state: BEGAN }, { state: ACTIVE, scale: 1.2, focalX: 200, focalY: 300 }, { state: ACTIVE, scale: 1.4, focalX: 200, focalY: 300 }, { state: END, scale: 1.4 }])
    expect(screen.getByLabelText(/zoom\.level/).props.accessibilityLabel).not.toBe(before)
  })

  it('dragging on the background moves the picture, not the boxes', async () => {
    await show()
    const before = leftOf('Orders')
    expect(before).toBe(40)
    // the far corner of the canvas holds no box
    await fire('connections-pan', [{ state: BEGAN, x: 395, y: 595 }, { state: ACTIVE, x: 395, y: 595, translationX: 30, translationY: 20 }, { state: END, translationX: 30, translationY: 20 }])
    expect(leftOf('Orders')).toBe(before)
  })

  it('tapping a box opens its sheet, and the Cash book opens the Cash book', async () => {
    await show()
    const orders = centreOf('t1')
    await fire('connections-tap', [{ state: BEGAN, x: orders.x, y: orders.y }, { state: ACTIVE, x: orders.x, y: orders.y }, { state: END, x: orders.x, y: orders.y }])
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/table/[id]', params: { id: 't1' } })
    const cash = centreOf('L')
    await fire('connections-tap', [{ state: BEGAN, x: cash.x, y: cash.y }, { state: ACTIVE, x: cash.x, y: cash.y }, { state: END, x: cash.x, y: cash.y }])
    expect(mockNavigate).toHaveBeenCalledWith('/cashbook')
  })

  it('a tap on empty canvas opens nothing', async () => {
    await show()
    await fire('connections-tap', [{ state: BEGAN, x: 395, y: 595 }, { state: ACTIVE, x: 395, y: 595 }, { state: END, x: 395, y: 595 }])
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('dragging a box moves that box only, follows the zoom, and is remembered', async () => {
    await show()
    const orders = centreOf('t1')
    const cashBefore = leftOf('Cash book')
    const before = leftOf('Orders')
    await fire('connections-pan', [
      { state: BEGAN, x: orders.x, y: orders.y },
      { state: ACTIVE, x: orders.x + 10, y: orders.y, translationX: 10, translationY: 0 },
      { state: ACTIVE, x: orders.x + 60, y: orders.y + 30, translationX: 60, translationY: 30 },
      { state: END, translationX: 60, translationY: 30 },
    ])
    // the picture is zoomed, so 60 points on the screen are 60 / zoom points of the map
    expect(leftOf('Orders')).toBeCloseTo(before + 60 / orders.z, 3)
    expect(leftOf('Cash book')).toBe(cashBefore)
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem('connections-layout:v1:b1')) ?? '{}').t1).toBeDefined())
  })

  it('the list says the same in words and opens a sheet', async () => {
    await show()
    await fireEvent.press(screen.getByText('connections.list'))
    await fireEvent.press(screen.getAllByLabelText('Orders').at(-1) as never)
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/table/[id]', params: { id: 't1' } })
  })
})
