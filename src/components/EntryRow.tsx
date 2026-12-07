import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { formatDay } from '@/lib/format'
import { radii, space, usePalette } from '@/lib/theme'
import { Money, Pill, Text } from './ui'

export interface EntryLine {
  id: string
  date: string
  memo: string | null
  counterparty: string | null
  amount: number
  type: 'INCOME' | 'EXPENSE' | null
  category: { name: string } | null
  // posted by an invoice or a table (gold, cannot be edited here)
  locked?: boolean
  runningBalance?: number
}

// One Cash book line: what, when, which category, how much (green in, red out); gold when another table or an
// invoice posted it; a tag while it is still waiting on the phone to be sent.
export function EntryRow({
  entry,
  currency,
  onPress,
  onDelete,
  waiting,
}: {
  entry: EntryLine
  currency: string
  onPress?: () => void
  /** for a screen reader: the same action a swipe gives */
  onDelete?: () => void
  waiting?: boolean
}) {
  const { t } = useTranslation()
  const p = usePalette()
  const income = entry.type === 'INCOME'
  const label = `${entry.memo ?? t('cashbook.uncategorized')}, ${formatDay(entry.date)}, ${income ? t('cashbook.income') : t('cashbook.expense')} ${entry.amount}`
  const body = (
    <View
      accessible
      accessibilityLabel={waiting ? `${label}, ${t('waiting.tag')}` : label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radii.control, backgroundColor: entry.locked ? p.brassRow : p.card, borderWidth: 1, borderColor: waiting ? p.brass : p.line, borderStyle: waiting ? 'dashed' : 'solid' }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1}>{entry.memo || entry.counterparty || entry.category?.name || t('cashbook.uncategorized')}</Text>
        <Text variant="small" soft numberOfLines={1}>
          {formatDay(entry.date)} · {entry.category?.name ?? t('cashbook.uncategorized')}
          {entry.locked ? ` · ${t('home.lockedFrom')}` : ''}
        </Text>
        {waiting ? <Pill label={t('waiting.tag')} tone="warn" /> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Money value={income ? entry.amount : -entry.amount} currency={currency} tone={income ? 'in' : 'out'} />
        {entry.runningBalance !== undefined ? (
          <Text variant="small" soft>
            {t('cashbook.balanceAfter')} {entry.runningBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </Text>
        ) : null}
      </View>
    </View>
  )
  if (!onPress) return body
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      accessibilityActions={onDelete ? [{ name: 'delete', label: t('common.delete') }] : undefined}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'delete') onDelete?.()
      }}
    >
      {body}
    </Pressable>
  )
}
