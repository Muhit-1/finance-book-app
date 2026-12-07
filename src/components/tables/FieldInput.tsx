import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Chip, Row, SwitchRow, Text, TextField } from '@/components/ui'
import type { TableField } from '@/lib/api/types'
import { addDays, todayIso } from '@/lib/format'
import { isIsoDate, type DraftValue } from '@/lib/table-form'
import { space, usePalette } from '@/lib/theme'
import { LinkPicker } from './LinkPicker'

// One column of the row form, by type. Worked-out columns never come here (the server fills them in).
export function FieldInput({ field, value, onChange, error }: { field: TableField; value: DraftValue; onChange: (value: DraftValue) => void; error?: string | null }) {
  const { t } = useTranslation()
  const text = typeof value === 'string' ? value : ''

  switch (field.type) {
    case 'TICK':
      return <SwitchRow label={field.name} value={value === true} onValueChange={onChange} />
    case 'LINK':
      return <LinkPicker field={field} value={Array.isArray(value) ? value : []} onChange={onChange} error={error} />
    case 'CHOICE': {
      const options = Array.isArray(field.config.options) ? (field.config.options as string[]) : []
      return (
        <View style={{ gap: space.xs }}>
          <Text variant="label" soft>{field.name}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {options.map((option) => (
              <Chip key={option} label={option} selected={text === option} onPress={() => onChange(text === option ? '' : option)} />
            ))}
          </Row>
          {error ? <ErrorText message={error} /> : null}
        </View>
      )
    }
    case 'DATE':
      return (
        <View style={{ gap: space.xs }}>
          <TextField label={field.name} value={text} onChangeText={onChange} keyboardType="numbers-and-punctuation" autoCapitalize="none" placeholder="2026-10-25" error={error} />
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={t('common.today')} selected={text === todayIso()} onPress={() => onChange(todayIso())} />
            <Chip label={t('entry.previousDay')} onPress={() => onChange(addDays(isIsoDate(text) ? text : todayIso(), -1))} />
            <Chip label={t('entry.nextDay')} onPress={() => onChange(addDays(isIsoDate(text) ? text : todayIso(), 1))} />
            {text ? <Chip label={t('common.clear')} onPress={() => onChange('')} /> : null}
          </Row>
        </View>
      )
    case 'NUMBER':
    case 'MONEY':
      return <TextField label={field.name} value={text} onChangeText={onChange} keyboardType="decimal-pad" error={error} />
    default:
      return <TextField label={field.name} value={text} onChangeText={onChange} multiline maxLength={4000} error={error} />
  }
}

function ErrorText({ message }: { message: string }) {
  const p = usePalette()
  return <Text variant="small" color={p.rust}>{message}</Text>
}
