import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { describeError } from '@/lib/api/client'
import { useCombined } from '@/lib/api/hooks'
import { space } from '@/lib/theme'
import { Card, ErrorNote, Loading, Money, Note, Row, SectionTitle, Text } from './ui'

// Every business the person owns in one place. Money in different currencies is never added together: each
// currency has its own total, and the businesses are listed under them.
export function CombinedHome({ onOpen }: { onOpen: (businessId: string) => void }) {
  const { t } = useTranslation()
  const { data, error, isLoading, refetch } = useCombined()
  if (isLoading) return <Loading />
  if (error && !data) return <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
  if (!data) return null
  return (
    <View style={{ gap: space.md }}>
      {data.mixedCurrencies ? <Note tone="warn" message={t('reports.mixed')} /> : null}
      {(data.byCurrency ?? []).map((c) => (
        <Card key={c.currency}>
          <Text variant="label" soft>{c.currency}</Text>
          <Money value={c.balance} currency={c.currency} variant="title" tone={c.balance < 0 ? 'out' : 'plain'} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Money value={c.totalIncome} currency={c.currency} tone="in" variant="small" />
            <Money value={-c.totalExpense} currency={c.currency} tone="out" variant="small" />
          </Row>
        </Card>
      ))}
      <SectionTitle>{t('reports.perBusiness')}</SectionTitle>
      {data.businesses.map((b) => (
        <Pressable key={b.businessId} accessibilityRole="button" accessibilityLabel={b.businessName} onPress={() => onOpen(b.businessId)}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{b.businessName}</Text>
              <Money value={b.balance} currency={b.currency} tone={b.balance < 0 ? 'out' : 'plain'} />
            </Row>
          </Card>
        </Pressable>
      ))}
    </View>
  )
}
