import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { Button, Chip, ErrorNote, Row, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useBusinessTemplates, useCreateFromTemplate } from '@/lib/api/summaries'
import type { Business } from '@/lib/api/types'
import { radii, space, usePalette } from '@/lib/theme'

const CURRENCIES = ['BDT', 'USD', 'EUR', 'CNY']

// "Start a new business": a name, a currency and what to start from (blank, or a set of ready tables).
// Opened from the list of businesses; `startKey` is the template that was tapped there.
export function NewBusinessSheet({ visible, startKey, onClose, onCreated }: { visible: boolean; startKey: string; onClose: () => void; onCreated: (business: Business) => void }) {
  const { t } = useTranslation()
  const p = usePalette()
  const { data: templates } = useBusinessTemplates()
  const create = useCreateFromTemplate()
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('EUR')
  const [bangladesh, setBangladesh] = useState(false)
  const [key, setKey] = useState(startKey)
  const [nameError, setNameError] = useState<string | null>(null)

  async function submit() {
    const trimmed = name.trim()
    if (!trimmed) return setNameError(t('bizlist.nameRequired'))
    setNameError(null)
    try {
      const made = await create.mutateAsync({ key, name: trimmed, currency, country: bangladesh ? 'BD' : null })
      onCreated(made)
    } catch {
      // shown below from create.error
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('bizlist.newTitle')}>
      <TextField label={t('bizlist.name')} value={name} onChangeText={setName} maxLength={120} error={nameError} autoFocus />
      <Text variant="label" soft>
        {t('bizlist.currency')}
      </Text>
      <Row style={{ flexWrap: 'wrap' }}>
        {CURRENCIES.map((c) => (
          <Chip key={c} label={c} selected={currency === c} onPress={() => setCurrency(c)} />
        ))}
      </Row>
      <Text variant="label" soft>
        {t('bizlist.country')}
      </Text>
      <Row>
        <Chip label={t('bizlist.bangladesh')} selected={bangladesh} onPress={() => setBangladesh(true)} />
        <Chip label={t('bizlist.otherCountry')} selected={!bangladesh} onPress={() => setBangladesh(false)} />
      </Row>
      <Text variant="label" soft>
        {t('bizlist.startFrom')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {(templates ?? []).map((tpl) => {
          const on = tpl.key === key
          return (
            <Pressable
              key={tpl.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${tpl.name}. ${tpl.tables.join(', ') || tpl.description}`}
              onPress={() => setKey(tpl.key)}
              style={{ width: '48%', minHeight: 72, padding: space.md, borderRadius: radii.card, borderWidth: on ? 2 : 1, borderColor: on ? p.stamp : p.line, backgroundColor: on ? p.stampSoft : p.card }}
            >
              <Text variant="label">{tpl.name}</Text>
              <Text variant="small" soft numberOfLines={3}>
                {tpl.tables.join(', ') || t('bizlist.blankBody')}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {create.error ? <ErrorNote message={describeError(create.error, t)} /> : null}
      <Button label={create.isPending ? t('bizlist.creating') : t('bizlist.create', { name: name.trim() || t('bizlist.theBusiness') })} loading={create.isPending} onPress={() => void submit()} />
    </Sheet>
  )
}
