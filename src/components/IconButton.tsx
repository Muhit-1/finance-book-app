import { Pressable } from 'react-native'
import { MIN_TOUCH, radii, usePalette } from '@/lib/theme'
import { Icon, type IconName } from './Icon'

/** A square outline button with one icon: the "more" button of a toolbar, an arrow. The label is for screen readers. */
export function IconButton({ name, label, onPress, bare = false }: { name: IconName; label: string; onPress: () => void; /** no border, no fill: just the icon */ bare?: boolean }) {
  const p = usePalette()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        { width: MIN_TOUCH, minHeight: MIN_TOUCH, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] },
        !bare && { borderWidth: 1, borderColor: p.line, backgroundColor: p.card },
      ]}
    >
      <Icon name={name} size="lg" color={bare ? p.inkSoft : p.ink} />
    </Pressable>
  )
}
