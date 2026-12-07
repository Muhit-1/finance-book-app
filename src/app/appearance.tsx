import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Card, Money, Screen, Text } from '@/components/ui'
import { MIN_TOUCH, radii, space, THEMES, type TextSize, type ThemeMode, usePalette, useTheme } from '@/lib/theme'

// One row of choices with one chosen, drawn as a joined strip (Light / Dark / Phone setting).
function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string }[]; onChange: (key: T) => void }) {
  const p = usePalette()
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', borderWidth: 1, borderColor: p.line, borderRadius: radii.control, overflow: 'hidden', backgroundColor: p.card }}>
      {options.map((option, index) => {
        const on = option.key === value
        return (
          <Pressable
            key={option.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.key)}
            style={{ flex: 1, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.stampSoft : p.card, borderLeftWidth: index === 0 ? 0 : 1, borderLeftColor: p.line }}
          >
            <Text variant="label" color={on ? p.stamp : p.ink}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

// More → Appearance: the theme, light or dark, and the text size. Kept on this phone only.
export default function Appearance() {
  const { t } = useTranslation()
  const p = usePalette()
  const { prefs, scheme, setTheme, setMode, setTextSize } = useTheme()

  const modes: { key: ThemeMode; label: string }[] = [
    { key: 'light', label: t('appearance.light') },
    { key: 'dark', label: t('appearance.dark') },
    { key: 'auto', label: t('appearance.auto') },
  ]
  const sizes: { key: TextSize; label: string }[] = [
    { key: 'normal', label: t('appearance.normal') },
    { key: 'large', label: t('appearance.large') },
    { key: 'largest', label: t('appearance.largest') },
  ]

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('appearance.title') }} />
      <Text variant="label" soft accessibilityRole="header">
        {t('appearance.theme')}
      </Text>
      {THEMES.map((theme) => {
        const on = theme.key === prefs.theme
        const colours = theme[scheme]
        return (
          <Pressable
            key={theme.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${theme.name}. ${theme.description}`}
            onPress={() => setTheme(theme.key)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH + 8, padding: space.md, borderRadius: radii.card, borderWidth: on ? 2 : 1, borderColor: on ? p.stamp : p.line, backgroundColor: p.card }}
          >
            <View style={{ flexDirection: 'row', gap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {[colours.paper, colours.ink, colours.stamp, colours.stampSoft].map((colour, i) => (
                <View key={i} style={{ width: 20, height: 20, borderRadius: radii.round, backgroundColor: colour, borderWidth: 1, borderColor: p.line }} />
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="label">{theme.name}</Text>
              <Text variant="small" soft>
                {theme.description}
              </Text>
            </View>
            <View style={{ width: 22, height: 22, borderRadius: radii.round, borderWidth: 2, borderColor: on ? p.stamp : p.line, alignItems: 'center', justifyContent: 'center' }}>
              {on ? <View style={{ width: 10, height: 10, borderRadius: radii.round, backgroundColor: p.stamp }} /> : null}
            </View>
          </Pressable>
        )
      })}

      <Text variant="label" soft accessibilityRole="header" style={{ marginTop: space.sm }}>
        {t('appearance.mode')}
      </Text>
      <Segmented value={prefs.mode} options={modes} onChange={setMode} />

      <Text variant="label" soft accessibilityRole="header" style={{ marginTop: space.sm }}>
        {t('appearance.textSize')}
      </Text>
      <Segmented value={prefs.textSize} options={sizes} onChange={setTextSize} />

      <Card>
        <Text variant="label" soft>
          {t('appearance.preview')}
        </Text>
        <Money value={11300} currency="BDT" variant="title" />
        <Text>{t('appearance.sample')}</Text>
      </Card>
    </Screen>
  )
}
