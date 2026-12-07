import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '@/components/Select'
import { Card, Chip, ErrorNote, Loading, Money, Row, Screen, Text } from '@/components/ui'
import { useAccounts } from '@/lib/api/accounts'
import { describeError } from '@/lib/api/client'
import { useMonthly } from '@/lib/api/reports'
import { useBusiness } from '@/lib/BusinessContext'
import { defaultStartMonth, monthLabel, shiftMonth } from '@/lib/ranges'
import { IconButton } from '@/components/IconButton'

const WINDOWS = [6, 12]

// Month by month: money in, money out, what was left, and the balance at the end of each month (UTC calendar months).
export default function Monthly() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: accounts } = useAccounts(business?.id)
  const [months, setMonths] = useState(12)
  const [start, setStart] = useState(() => defaultStartMonth(12))
  const [accountId, setAccountId] = useState('')
  const { data, error, isLoading, refetch } = useMonthly(business?.id, { accountId: accountId || undefined, start, months })
  const currency = business?.currency ?? 'BDT'

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('reports.monthly') }} />
      <Row style={{ flexWrap: 'wrap' }}>
        {WINDOWS.map((n) => (
          <Chip key={n} label={t('reports.lastMonths', { count: n })} selected={months === n} onPress={() => { setMonths(n); setStart(defaultStartMonth(n)) }} />
        ))}
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton name="left" label={t('reports.earlier')} onPress={() => setStart(shiftMonth(start, -months))} />
        <Text variant="label">{monthLabel(start)} – {monthLabel(shiftMonth(start, months - 1))}</Text>
        <IconButton name="right" label={t('reports.later')} onPress={() => setStart(shiftMonth(start, months))} />
      </Row>
      {accounts && accounts.length > 1 ? <Select<string> label={t('entry.account')} value={accountId} options={[{ value: '', label: t('cashbook.allBooks') }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} onChange={setAccountId} /> : null}
      {isLoading ? <Loading /> : null}
      {error ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data ? (
        <>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text soft>{t('reports.opening')}</Text>
              <Money value={data.openingBalance} currency={currency} />
            </Row>
          </Card>
          {data.rows.map((row) => (
            <Card key={row.month}>
              <Text variant="heading">{monthLabel(row.month)}</Text>
              <Row style={{ justifyContent: 'space-between' }}>
                <Money value={row.moneyIn} currency={currency} tone="in" variant="small" />
                <Money value={-row.moneyOut} currency={currency} tone="out" variant="small" />
                <Money value={row.net} currency={currency} variant="small" tone={row.net < 0 ? 'out' : 'plain'} />
              </Row>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text soft variant="small">{t('reports.closing')}</Text>
                <Money value={row.closingBalance} currency={currency} variant="small" />
              </Row>
            </Card>
          ))}
          <Card>
            <Text variant="label">{t('reports.totals')}</Text>
            <Row style={{ justifyContent: 'space-between' }}>
              <Money value={data.totals.moneyIn} currency={currency} tone="in" />
              <Money value={-data.totals.moneyOut} currency={currency} tone="out" />
              <Money value={data.totals.net} currency={currency} tone={data.totals.net < 0 ? 'out' : 'plain'} />
            </Row>
          </Card>
        </>
      ) : null}
    </Screen>
  )
}
