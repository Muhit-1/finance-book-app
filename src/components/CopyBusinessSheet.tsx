import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { Button, ErrorNote, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useCopyBusiness } from '@/lib/api/summaries'
import type { Business } from '@/lib/api/types'
import { radii, space, usePalette } from '@/lib/theme'

function Choice({ on, title, body, onPress }: { on: boolean; title: string; body: string; onPress: () => void }) {
  const p = usePalette()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radii.card, borderWidth: on ? 2 : 1, borderColor: on ? p.stamp : p.line, backgroundColor: on ? p.stampSoft : p.card }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="label">{title}</Text>
        <Text variant="small" soft>
          {body}
        </Text>
      </View>
      <View style={{ width: 22, height: 22, borderRadius: radii.round, borderWidth: 2, borderColor: on ? p.stamp : p.line, alignItems: 'center', justifyContent: 'center' }}>
        {on ? <View style={{ width: 10, height: 10, borderRadius: radii.round, backgroundColor: p.stamp }} /> : null}
      </View>
    </Pressable>
  )
}

// "Make a copy of a business": with its rows, or only its design. Cash book entries are never copied.
export function CopyBusinessSheet({ visible, business, onClose, onCopied }: { visible: boolean; business: { id: string; name: string }; onClose: () => void; onCopied: (made: Business) => void }) {
  const { t } = useTranslation()
  const copy = useCopyBusiness()
  const [name, setName] = useState(t('bizlist.copyNameDefault', { name: business.name }))
  const [withRows, setWithRows] = useState(true)

  async function submit() {
    try {
      const made = await copy.mutateAsync({ id: business.id, name: name.trim() || t('bizlist.copyNameDefault', { name: business.name }), withRows })
      onCopied(made)
    } catch {
      // shown below from copy.error
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('bizlist.copyTitle', { name: business.name })}>
      <TextField label={t('bizlist.copyName')} value={name} onChangeText={setName} maxLength={120} />
      <Choice on={withRows} title={t('bizlist.withRows')} body={t('bizlist.withRowsBody')} onPress={() => setWithRows(true)} />
      <Choice on={!withRows} title={t('bizlist.designOnly')} body={t('bizlist.designOnlyBody')} onPress={() => setWithRows(false)} />
      <Text variant="small" soft>
        {t('bizlist.copyNote')}
      </Text>
      {copy.error ? <ErrorNote message={describeError(copy.error, t)} /> : null}
      <Button label={copy.isPending ? t('bizlist.copying') : t('bizlist.copyButton')} loading={copy.isPending} onPress={() => void submit()} />
    </Sheet>
  )
}
