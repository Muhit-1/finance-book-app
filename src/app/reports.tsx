import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { RangePicker } from '@/components/RangePicker'
import { Select } from '@/components/Select'
import { Button, Card, Chip, EmptyState, ErrorNote, Loading, Money, Note, Row, Screen, SectionTitle, Text } from '@/components/ui'
import { useAccounts } from '@/lib/api/accounts'
import { api, describeError } from '@/lib/api/client'
import { reportQuery, useCombinedReport, useReport } from '@/lib/api/reports'
import { useBusiness } from '@/lib/BusinessContext'
import { shareBytes, shareText } from '@/lib/files'
import { formatDay, formatMoney, isIsoDay } from '@/lib/format'
import { presetRange, type DayRange } from '@/lib/ranges'
import { reportCsv } from '@/lib/report-csv'
import { space } from '@/lib/theme'

// A report for a period: totals, money by category, every entry. Shared as a CSV file (opens in Excel and Sheets)
// or a PDF. With several businesses it can also total them all, never mixing currencies.
export default function Reports() {
  const { t } = useTranslation()
  const { business, businesses } = useBusiness()
  const { data: accounts } = useAccounts(business?.id)
  const [range, setRange] = useState<DayRange>(presetRange('thisMonth'))
  const [accountId, setAccountId] = useState('')
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const valid = isIsoDay(range.from) && isIsoDay(range.to) && range.from <= range.to
  const single = useReport(valid && !all ? business?.id : undefined, { from: range.from, to: range.to, accountId: accountId || undefined })
  const combined = useCombinedReport({ from: range.from, to: range.to }, valid && all)
  const currency = business?.currency ?? 'BDT'

  async function sharePdf() {
    setProblem(null)
    setBusy('pdf')
    try {
      const query = reportQuery({ from: range.from, to: range.to, accountId: all ? undefined : accountId || undefined })
      const path = all ? `/reports/pdf?${query}` : `/businesses/${business?.id}/reports/pdf?${query}`
      const { bytes } = await api.getBytes(path)
      await shareBytes(bytes, `report-${range.from}-${range.to}.pdf`, 'application/pdf')
    } catch (e) {
      setProblem(describeError(e, t))
    } finally {
      setBusy(null)
    }
  }

  async function shareCsv() {
    if (!single.data) return
    setProblem(null)
    setBusy('csv')
    try {
      const csv = reportCsv(single.data.transactions, { date: t('reports.csvDate'), type: t('reports.csvType'), entry: t('reports.csvEntry'), category: t('entry.category'), who: t('entry.counterparty'), amount: t('entry.amount'), income: t('cashbook.income'), expense: t('cashbook.expense') })
      await shareText(csv, `report-${range.from}-${range.to}.csv`, 'text/csv')
    } catch (e) {
      setProblem(describeError(e, t))
    } finally {
      setBusy(null)
    }
  }

  const active = all ? combined : single
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('reports.title') }} />
      <RangePicker value={range} onChange={setRange} />
      {businesses.length > 1 ? (
        <Row>
          <Chip label={business?.name ?? ''} selected={!all} onPress={() => setAll(false)} />
          <Chip label={t('business.combined')} selected={all} onPress={() => setAll(true)} />
        </Row>
      ) : null}
      {!all && accounts && accounts.length > 1 ? <Select<string> label={t('entry.account')} value={accountId} options={[{ value: '', label: t('cashbook.allBooks') }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} onChange={setAccountId} /> : null}
      {!valid ? <ErrorNote message={t('reports.badRange')} /> : null}
      {valid && active.isLoading ? <Loading /> : null}
      {active.error ? <ErrorNote message={describeError(active.error, t)} onRetry={() => void active.refetch()} /> : null}

      {!all && single.data ? (
        <>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <View>
                <Text variant="small" soft>{t('home.moneyIn')}</Text>
                <Money value={single.data.totals.totalIncome} currency={currency} tone="in" />
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="small" soft>{t('home.moneyOut')}</Text>
                <Money value={single.data.totals.totalExpense} currency={currency} tone="out" />
              </View>
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label">{t('reports.net')}</Text>
              <Money value={single.data.totals.balance} currency={currency} variant="heading" tone={single.data.totals.balance < 0 ? 'out' : 'plain'} />
            </Row>
          </Card>
          <SectionTitle>{t('reports.byCategory')}</SectionTitle>
          {single.data.byCategory.length === 0 ? <EmptyState title={t('reports.nothing')} /> : null}
          {single.data.byCategory.map((c) => (
            <Row key={`${c.type}-${c.categoryId ?? c.categoryName}`} style={{ justifyContent: 'space-between' }}>
              <Text style={{ flex: 1 }}>{c.categoryName}</Text>
              <Money value={c.type === 'INCOME' ? c.total : -c.total} currency={currency} tone={c.type === 'INCOME' ? 'in' : 'out'} variant="small" />
            </Row>
          ))}
          <SectionTitle>{`${t('reports.entries')} (${single.data.transactions.length})`}</SectionTitle>
          {single.data.transactions.slice(0, 200).map((tx) => (
            <Row key={tx.id} style={{ justifyContent: 'space-between', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1}>{tx.memo || tx.counterparty || tx.categoryName || t('cashbook.uncategorized')}</Text>
                <Text variant="small" soft>{formatDay(tx.date)}</Text>
              </View>
              <Money value={tx.type === 'INCOME' ? tx.amount : -tx.amount} currency={currency} tone={tx.type === 'INCOME' ? 'in' : 'out'} variant="small" />
            </Row>
          ))}
          {single.data.transactions.length > 200 ? <Note message={t('reports.moreInFile', { count: single.data.transactions.length - 200 })} /> : null}
        </>
      ) : null}

      {all && combined.data ? (
        <>
          {combined.data.mixedCurrencies ? <Note tone="warn" message={t('reports.mixed')} /> : null}
          {combined.data.byCurrency.map((c) => (
            <Card key={c.currency}>
              <Text variant="heading">{c.currency}</Text>
              <Row style={{ justifyContent: 'space-between' }}>
                <Money value={c.totalIncome} currency={c.currency} tone="in" />
                <Money value={-c.totalExpense} currency={c.currency} tone="out" />
                <Money value={c.balance} currency={c.currency} tone={c.balance < 0 ? 'out' : 'plain'} />
              </Row>
            </Card>
          ))}
          <SectionTitle>{t('reports.perBusiness')}</SectionTitle>
          {combined.data.businesses.map((b) => (
            <Card key={b.business.id}>
              <Text variant="label">{b.business.name}</Text>
              <Row style={{ justifyContent: 'space-between' }}>
                <Money value={b.totals.totalIncome} currency={b.business.currency} tone="in" variant="small" />
                <Money value={-b.totals.totalExpense} currency={b.business.currency} tone="out" variant="small" />
                <Text variant="small">{formatMoney(b.totals.balance, b.business.currency)}</Text>
              </Row>
            </Card>
          ))}
        </>
      ) : null}

      {problem ? <ErrorNote message={problem} /> : null}
      {valid ? (
        <Row style={{ flexWrap: 'wrap' }}>
          <Button label={busy === 'pdf' ? t('invoices.preparing') : t('reports.sharePdf')} loading={busy === 'pdf'} onPress={() => void sharePdf()} />
          {!all ? <Button kind="ghost" label={busy === 'csv' ? t('invoices.preparing') : t('reports.shareCsv')} loading={busy === 'csv'} disabled={!single.data} onPress={() => void shareCsv()} /> : null}
        </Row>
      ) : null}
    </Screen>
  )
}
