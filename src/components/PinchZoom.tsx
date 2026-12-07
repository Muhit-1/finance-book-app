import { useState, type ReactNode } from 'react'
import { Animated, View } from 'react-native'
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler'
import { liveScale, settleZoom, ZOOM_MAX, ZOOM_MIN } from '@/lib/zoom'

// Two fingers apart zoom in, together zoom out. While the fingers are down the content is scaled live (cheap, no
// re-layout); when they let go the new zoom is handed to the screen, which draws everything at the new size.
// The zoom buttons next to it do the same for people who cannot pinch.
export function PinchZoom({
  value,
  onChange,
  min = ZOOM_MIN,
  max = ZOOM_MAX,
  fill = true,
  children,
}: {
  value: number
  onChange: (zoom: number) => void
  min?: number
  max?: number
  /** take all the room the parent gives (a grid); false sizes itself to the content (a picture in a page) */
  fill?: boolean
  children: ReactNode
}) {
  const [live] = useState(() => new Animated.Value(1))
  const gesture = usePinchGesture({
    runOnJS: true,
    testID: 'pinch-zoom',
    onUpdate: (event) => live.setValue(liveScale(value, event.scale, min, max)),
    onDeactivate: (event) => {
      live.setValue(1)
      onChange(settleZoom(value, event.scale, min, max))
    },
    onFinalize: () => live.setValue(1),
  })
  return (
    <GestureDetector gesture={gesture}>
      <View style={fill ? { flex: 1 } : undefined}>
        <Animated.View
          style={{ flex: fill ? 1 : undefined, transform: [{ scale: live }], transformOrigin: 'top left' }}
        >
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  )
}
