import { TextInput, View } from 'react-native'
import { fontFor, MIN_TOUCH, radii, space, type, useTheme } from '@/lib/theme'
import { Icon } from '@/components/Icon'

// A search box that takes one line: a magnifier, the words, nothing else. The label is for the screen reader.
export function SearchField({ label, value, onChangeText, placeholder, autoFocus }: { label: string; value: string; onChangeText: (text: string) => void; placeholder?: string; autoFocus?: boolean }) {
  const { palette: p, textScale } = useTheme()
  return (
    <View style={{ flex: 1, minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderColor: p.line, borderRadius: radii.control, paddingHorizontal: space.md, backgroundColor: p.card }}>
      <Icon name="search" size="md" color={p.inkSoft} />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={p.inkSoft}
        returnKeyType="search"
        autoFocus={autoFocus}
        maxFontSizeMultiplier={1.6}
        style={{ flex: 1, minHeight: MIN_TOUCH, color: p.ink, fontSize: type.body.size * textScale, fontFamily: fontFor('400'), paddingVertical: 0 }}
      />
    </View>
  )
}
