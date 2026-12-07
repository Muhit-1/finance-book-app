import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { RangePicker } from '@/components/RangePicker'
import { Select } from '@/components/Select'
import { Card, EmptyState, ErrorNote, Loading, Money, Row, Screen, SectionTitle, Text } from '@/components/ui'
import { useAccounts } from '@/lib/api/accounts'
import { describeError } from '@/lib/api/client'
import { useFundStatement } from '@/lib/api/reports'
import type { StatementSide } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { isIsoDay } from '@/lib/format'
import { presetRange, type DayRange } from '@/lib/ranges'
import { space } from '@/lib/theme'

// Money in and money out, grouped by the headings categories are filed under, for a cash book or the whole business.
export default function Statement() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: accounts } = useAccounts(business?.id)
  const [range, setRange] = useState<DayRange>(presetRange('thisMonth'))
  const [accountId, setAccountId] = useState('')
  const valid = isIsoDay(range.from) && isIsoDay(range.to) && range.from <= range.to
  const { data, error, isLoading, refetch } = useFundStatement(valid ? business?.id : undefined, { accountId: accountId || undefined, from: range.from, to: range.to })
  const currency = business?.currency ?? 'BDT'

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('reports.statement') }} />
      <RangePicker value={range} onChange={setRange} />
      {accounts && accounts.length > 1 ? <Select<string> label={t('entry.account')} value={accountId} options={[{ value: '', label: t('cashbook.allBooks') }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} onChange={setAccountId} /> : null}
      {!valid ? <ErrorNote message={t('reports.badRange')} /> : null}
      {valid && isLoading ? <Loading /> : null}
      {error ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data ? (
        <>
          <Side title={t('cashbook.income')} side={data.moneyIn} currency={currency} tone="in" />
          <Side title={t('cashbook.expense')} side={data.moneyOut} currency={currency} tone="out" />
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="heading">{t('home.balance')}</Text>
              <Money value={data.balance} currency={currency} variant="heading" tone={data.balance < 0 ? 'out' : 'plain'} />
            </Row>
          </Card>
        </>
      ) : null}
    </Screen>
  )
}

function Side({ title, side, currency, tone }: { title: string; side: StatementSide; currency: string; tone: 'in' | 'out' }) {
  const { t } = useTranslation()
  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <SectionTitle>{title}</SectionTitle>
        <Money value={side.total} currency={currency} tone={tone} />
      </Row>
      {side.groups.length === 0 ? <EmptyState title={t('reports.nothing')} /> : null}
      {side.groups.map((group) => (
        <Card key={group.name}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label">{group.name || t('reports.other')}</Text>
            <Money value={group.total} currency={currency} variant="small" />
          </Row>
          {group.categories.map((c) => (
            <Row key={c.categoryId ?? c.name} style={{ justifyContent: 'space-between' }}>
              <Text soft variant="small" style={{ flex: 1 }}>{c.name} · {c.entries}</Text>
              <Money value={c.total} currency={currency} variant="small" />
            </Row>
          ))}
        </Card>
      ))}
    </View>
  )
}
