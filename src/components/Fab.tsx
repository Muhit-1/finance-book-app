import { Pressable } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDockSpace } from '@/lib/DockSpace'
import { DOCK } from '@/lib/layout'
import { radii, space, usePalette } from '@/lib/theme'
import { Icon } from './Icon'

/** The round "add" button in the corner of a list. On a tab page it floats just above the dock. */
export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  const p = usePalette()
  const insets = useSafeAreaInsets()
  const dock = useDockSpace()
  // above the dock (its top edge is clearBottom minus the breathing room), or above the phone's bottom edge
  const bottom = dock.clearBottom > 0 ? dock.clearBottom - DOCK.breathing + space.md : insets.bottom + space.lg
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        position: 'absolute',
        right: space.lg,
        bottom,
        width: 56,
        height: 56,
        borderRadius: radii.round,
        backgroundColor: p.stamp,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 4,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Icon name="plus" size="xl" color={p.onStamp} />
    </Pressable>
  )
}
