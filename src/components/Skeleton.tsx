import { useEffect, useState } from 'react'
import { Animated, View } from 'react-native'
import { radii, space, usePalette } from '@/lib/theme'

// Grey placeholder cards that pulse while a list loads, so the screen keeps its shape instead of showing a spinner.
export function SkeletonList({ count = 6, height = 64 }: { count?: number; height?: number }) {
  const p = usePalette()
  const [pulse] = useState(() => new Animated.Value(0.5))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse])
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ gap: space.sm, padding: space.lg }}>
      {Array.from({ length: count }, (_, i) => (
        <Animated.View key={i} style={{ height, borderRadius: radii.control, backgroundColor: p.line, opacity: pulse }} />
      ))}
    </View>
  )
}
