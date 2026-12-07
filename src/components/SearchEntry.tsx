import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'
import { Text } from '@/components/ui'
import { MIN_TOUCH, radii, space, usePalette } from '@/lib/theme'
import { Icon } from '@/components/Icon'

// A box that looks like a search field and opens the search screen (so the keyboard comes up there, not here).
export function SearchEntry() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="search"
      accessibilityLabel={t('searchpage.field')}
      onPress={() => router.push('/search')}
      style={{ minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderColor: p.line, borderRadius: radii.control, paddingHorizontal: space.md, backgroundColor: p.card }}
    >
      <Icon name="search" size="md" color={p.inkSoft} />
      <Text soft>{t('searchpage.field')}</Text>
    </Pressable>
  )
}
