import { act, render } from '@testing-library/react-native'
import { Text } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { PinchZoom } from '@/components/PinchZoom'

jest.setTimeout(30000)

const BEGAN = 2
const ACTIVE = 4
const END = 5

async function pinch(value: number, scales: number[], onChange = jest.fn(), min?: number, max?: number) {
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PinchZoom value={value} onChange={onChange} min={min} max={max}>
        <Text>map</Text>
      </PinchZoom>
    </GestureHandlerRootView>,
  )
  const last = scales[scales.length - 1]
  await act(async () => {
    fireGestureHandler(getByGestureTestId('pinch-zoom'), [
      { state: BEGAN },
      ...scales.map((scale) => ({ state: ACTIVE, scale })),
      { state: END, scale: last },
    ] as never)
  })
  return onChange
}

describe('pinch to zoom', () => {
  it('fingers apart zoom in by how far they moved', async () => {
    const onChange = await pinch(1, [1.1, 1.3, 1.6])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(1.6)
  })

  it('fingers together zoom out, from the zoom already set', async () => {
    const onChange = await pinch(1.5, [0.9, 0.5])
    expect(onChange).toHaveBeenCalledWith(0.75)
  })

  it('never goes past the limits', async () => {
    expect(await pinch(2, [3])).toHaveBeenCalledWith(2.5)
    expect(await pinch(0.7, [0.1])).toHaveBeenCalledWith(0.6)
  })

  it('a small pinch range can be given', async () => {
    expect(await pinch(1, [5], jest.fn(), 0.5, 1.5)).toHaveBeenCalledWith(1.5)
  })
})
