import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '@/components/Select'
import { Button, Card, ErrorNote, Loading, Note, Row, Screen, SectionTitle, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useAllEntries } from '@/lib/api/entries'
import { useHome } from '@/lib/api/hooks'
import { useTables } from '@/lib/api/tables'
import { useBusiness } from '@/lib/BusinessContext'
import { shareBytes, shareText } from '@/lib/files'
import { exportBookName, saveExport } from '@/lib/import/export-formulas'
import { cashbookExport } from '@/lib/import/export-rows'
import { exportFileName, toCsv, toXlsx } from '@/lib/import/export-table'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Take your data out: every table as a workbook with its formulas (it opens in Excel with the calculations alive,
// and Upload a sheet reads it back), or one table, or the Cash book as a CSV or Excel file.
export default function Export() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: home } = useHome(business?.id)
  const { data: tables } = useTables(business?.id)
  const [accountId, setAccountId] = useState('')
  const account = accountId || home?.accounts[0]?.id
  const { data: entries, isLoading: entriesLoading } = useAllEntries(business?.id, account)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function run(key: string, work: () => Promise<string>) {
    setProblem(null)
    setDone(null)
    setBusy(key)
    try {
      setDone(await work())
    } catch (e) {
      setProblem(describeError(e, t))
    } finally {
      setBusy(null)
    }
  }

  if (!business || !home) return <Loading />
  const mine = (tables ?? []).filter((x) => x.kind === 'TABLE')
  const accountName = home.accounts.find((a) => a.id === account)?.name ?? t('cashbook.title')
  const cashbook = () => cashbookExport(accountName, entries ?? [])

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('export.title') }} />
      <SectionTitle>{t('export.withFormulas')}</SectionTitle>
      <Card>
        <Text soft>{t('export.withFormulasBody')}</Text>
        <Button
          label={busy === 'all' ? t('invoices.preparing') : t('export.allTables')}
          loading={busy === 'all'}
          onPress={() => void run('all', async () => t('export.sheets', { count: await saveExport(business.id, exportBookName(business.name)) }))}
        />
      </Card>
      {mine.map((table) => (
        <Card key={table.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{table.name}</Text>
            <Button
              kind="ghost"
              label={busy === table.id ? t('invoices.preparing') : t('export.oneTable')}
              loading={busy === table.id}
              onPress={() => void run(table.id, async () => t('export.sheets', { count: await saveExport(business.id, exportBookName(table.name), table.id) }))}
            />
          </Row>
        </Card>
      ))}

      <SectionTitle>{t('export.cashbook')}</SectionTitle>
      <Card>
        <Text soft>{t('export.cashbookBody')}</Text>
        {home.accounts.length > 1 ? <Select<string> label={t('entry.account')} value={account} options={home.accounts.map((a) => ({ value: a.id, label: a.name }))} onChange={setAccountId} /> : null}
        {entriesLoading ? <Loading /> : null}
        <Row style={{ flexWrap: 'wrap' }}>
          <Button
            kind="ghost"
            label={t('export.csv')}
            loading={busy === 'csv'}
            disabled={!entries}
            onPress={() =>
              void run('csv', async () => {
                const sheet = cashbook()
                await shareText(toCsv(sheet.headers, sheet.rows), exportFileName(accountName, 'csv'), 'text/csv')
                return t('export.rowsDone', { count: sheet.rows.length })
              })
            }
          />
          <Button
            kind="ghost"
            label={t('export.excel')}
            loading={busy === 'xlsx'}
            disabled={!entries}
            onPress={() =>
              void run('xlsx', async () => {
                const sheet = cashbook()
                const XLSX = await import('xlsx')
                await shareBytes(toXlsx(XLSX, sheet.name, sheet.headers, sheet.rows), exportFileName(accountName, 'xlsx'), XLSX_MIME)
                return t('export.rowsDone', { count: sheet.rows.length })
              })
            }
          />
        </Row>
      </Card>

      {problem ? <ErrorNote message={problem} /> : null}
      {done ? <Note message={done} /> : null}
    </Screen>
  )
}
