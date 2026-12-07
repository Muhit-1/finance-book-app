import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { isIsoDay } from '@/lib/format'
import { presetOf, presetRange, RANGE_PRESETS, type DayRange } from '@/lib/ranges'
import { space } from '@/lib/theme'
import { Chip, Row, TextField } from './ui'

// "This month / Last month / ... " chips and the two days they stand for (which can also be typed).
export function RangePicker({ value, onChange }: { value: DayRange; onChange: (range: DayRange) => void }) {
  const { t } = useTranslation()
  const current = presetOf(value)
  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ flexWrap: 'wrap' }}>
        {RANGE_PRESETS.map((preset) => (
          <Chip key={preset} label={t(`reports.preset_${preset}`)} selected={current === preset} onPress={() => onChange(presetRange(preset))} />
        ))}
      </Row>
      <Row>
        <View style={{ flex: 1 }}>
          <TextField label={t('common.from')} value={value.from} onChangeText={(from) => onChange({ ...value, from })} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={isIsoDay(value.from) ? null : t('entry.dateInvalid')} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('common.to')} value={value.to} onChangeText={(to) => onChange({ ...value, to })} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={isIsoDay(value.to) ? null : t('entry.dateInvalid')} />
        </View>
      </Row>
    </View>
  )
}
