import { Pressable, View } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/ui'
import { radii, space, usePalette } from '@/lib/theme'
import { Icon } from '@/components/Icon'

export interface ActionItem {
  label: string
  hint?: string
  /** a coloured dot before the label (a sheet colour) */
  swatch?: string
  /** a check mark after the label (the current choice) */
  checked?: boolean
  danger?: boolean
  disabled?: boolean
  onPress?: () => void
}

export type ActionEntry = ActionItem | { heading: string } | 'separator'

// One list of things to do, in a panel from the bottom: the phone's version of the ⋮ menu. The panel closes first and
// then runs the chosen action, so an action that opens another panel or screen never fights with this one.
export function ActionSheet({ visible, onClose, title, items }: { visible: boolean; onClose: () => void; title?: string; items: ActionEntry[] }) {
  const p = usePalette()
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {items.map((item, index) => {
        if (item === 'separator') return <View key={`s${index}`} style={{ height: 1, backgroundColor: p.line }} />
        if ('heading' in item) {
          return (
            <Text key={`h${index}`} variant="label" soft accessibilityRole="header">
              {item.heading}
            </Text>
          )
        }
        return (
          <Pressable
            key={`${item.label}${index}`}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ disabled: Boolean(item.disabled), selected: Boolean(item.checked) }}
            disabled={item.disabled}
            onPress={() => {
              onClose()
              item.onPress?.()
            }}
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: item.disabled ? 0.5 : 1 }}
          >
            {item.swatch ? <View style={{ width: 16, height: 16, borderRadius: radii.round, backgroundColor: item.swatch }} /> : null}
            <View style={{ flex: 1 }}>
              <Text color={item.danger ? p.rust : undefined}>{item.label}</Text>
              {item.hint ? (
                <Text variant="small" soft>
                  {item.hint}
                </Text>
              ) : null}
            </View>
            {item.checked ? <Icon name="check" size="md" color={p.stamp} /> : null}
          </Pressable>
        )
      })}
    </Sheet>
  )
}
