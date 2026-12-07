import * as Clipboard from 'expo-clipboard'
import { Stack } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '@/components/Select'
import { useUndo } from '@/components/Undo'
import { Button, Card, ErrorNote, Loading, Money, Note, Pill, Row, Screen, SectionTitle, SwitchRow, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useHome } from '@/lib/api/hooks'
import { useBusiness } from '@/lib/BusinessContext'
import { CASHBOOK_TABLE } from '@/lib/import/cashbook-import'
import { checkPlans, planColumns, planSheets, withMapping, type SheetPlan } from '@/lib/import/import-plan'
import { chooseSpreadsheet } from '@/lib/pick'
import { useCashbookRunner } from '@/lib/import/useCashbookRunner'
import { checkWorkbookFile, fileExtension, readDelimitedFile, readWorkbook, type ReadResult } from '@/lib/import/workbook'
import type { CommitResult } from '@/lib/import/paste-import'
import { space, usePalette } from '@/lib/theme'

const TABLES = [CASHBOOK_TABLE]
const SHOW_PROBLEMS = 8

// Add many entries to a Cash book at once: paste rows copied from Excel or Google Sheets, or choose a .csv / .xlsx
// file. Every row is checked and explained before anything is saved; rows already in the Cash book are skipped; all
// rows are saved together or not at all; and the whole thing can be taken back.
export default function ImportCashbook() {
  const { t } = useTranslation()
  const p = usePalette()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data: home } = useHome(business?.id)
  const [accountId, setAccountId] = useState('')
  const account = accountId || home?.accounts[0]?.id
  const runner = useCashbookRunner(business?.id, account)

  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [plans, setPlans] = useState<SheetPlan[] | null>(null)
  const [createCategories, setCreateCategories] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<CommitResult | null>(null)

  const checks = useMemo(() => (runner && plans ? checkPlans(plans, TABLES, { cashbook: runner }, { createCategories }) : []), [runner, plans, createCategories])
  const check = checks[0]

  function load(result: ReadResult, name: string | null) {
    if (!result.ok) return setProblem(result.message)
    setFileName(name)
    setPlans(planSheets(result.sheets, TABLES))
    setProblem(null)
  }

  async function paste() {
    setProblem(null)
    const pasted = await Clipboard.getStringAsync()
    if (!pasted.trim()) return setProblem(t('import.clipboardEmpty'))
    setText(pasted)
    load(readDelimitedFile(pasted, 'Pasted'), null)
  }

  async function chooseFile() {
    setProblem(null)
    setReading(true)
    try {
      const picked = await chooseSpreadsheet()
      if ('cancelled' in picked) return
      if ('failed' in picked) return setProblem(t('import.fileFailed'))
      const early = checkWorkbookFile({ name: picked.sheet.name, size: picked.sheet.size }, picked.sheet.bytes)
      if (early) return setProblem(early)
      const result = fileExtension(picked.sheet.name) === 'xlsx' ? readWorkbook(await import('xlsx'), picked.sheet.bytes) : readDelimitedFile(new TextDecoder().decode(picked.sheet.bytes), picked.sheet.name)
      load(result, picked.sheet.name)
    } catch {
      setProblem(t('import.fileFailed'))
    } finally {
      setReading(false)
    }
  }

  async function save() {
    if (!runner || !check || check.ready.length === 0) return
    setSaving(true)
    setProblem(null)
    try {
      setDone(await runner.commit(check.ready, { createCategories }))
    } catch (e) {
      setProblem(`${describeError(e, t)} ${t('import.nothingAdded')}`)
    } finally {
      setSaving(false)
    }
  }

  async function undo() {
    if (!runner || !done) return
    setSaving(true)
    try {
      await runner.undo(done.batchId)
      notify(t('import.undone'))
      setDone(null)
      setPlans(null)
      setText('')
    } catch (e) {
      setProblem(describeError(e, t))
    } finally {
      setSaving(false)
    }
  }

  if (!business || !home) return <Loading />
  if (done) {
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: true, title: t('import.title') }} />
        <Card>
          <Text variant="heading">{t('import.added', { count: done.created })}</Text>
          <Text soft>{t('import.undoHint')}</Text>
        </Card>
        {problem ? <ErrorNote message={problem} /> : null}
        <Button kind="ghost" label={t('import.undo')} loading={saving} onPress={() => void undo()} />
        <Button label={t('common.done')} onPress={() => { setDone(null); setPlans(null); setText('') }} />
      </Screen>
    )
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('import.title') }} />
      <Text soft>{t('import.intro')}</Text>
      {home.accounts.length > 1 ? <Select<string> label={t('entry.account')} value={account} options={home.accounts.map((a) => ({ value: a.id, label: a.name }))} onChange={setAccountId} /> : null}

      <SectionTitle>{t('import.pasteTitle')}</SectionTitle>
      <TextField label={t('import.pasteLabel')} value={text} onChangeText={setText} multiline placeholder={t('import.pasteHint')} autoCapitalize="none" />
      <Row style={{ flexWrap: 'wrap' }}>
        <Button kind="ghost" label={t('import.pasteClipboard')} onPress={() => void paste()} />
        <Button kind="ghost" label={t('import.readText')} disabled={!text.trim()} onPress={() => load(readDelimitedFile(text, 'Pasted'), null)} />
      </Row>
      <SectionTitle>{t('import.fileTitle')}</SectionTitle>
      <Button kind="ghost" label={reading ? t('import.reading') : t('import.chooseFile')} loading={reading} onPress={() => void chooseFile()} />
      {problem ? <ErrorNote message={problem} /> : null}

      {plans && !runner ? <Loading /> : null}
      {plans && runner ? (
        <>
          <SectionTitle>{fileName ?? t('import.pasted')}</SectionTitle>
          {plans.map((plan, index) => (
            <Card key={plan.sheet.name + index}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="heading" style={{ flex: 1 }}>{plan.sheet.name}</Text>
                <Pill label={plan.tableKey ? t('import.goesToCashbook') : t('import.skipped')} tone={plan.tableKey ? 'good' : 'plain'} />
              </Row>
              {plan.reason ? <Text variant="small" soft>{plan.reason}</Text> : null}
              {plan.tableKey ? (
                <>
                  <Text variant="label" soft>{t('import.matchColumns')}</Text>
                  {planColumns(plan).map((column) => (
                    <Select<string>
                      key={column.key}
                      label={`${column.header}${column.example ? ` · ${column.example.slice(0, 24)}` : ''}`}
                      value={column.targetId ?? ''}
                      options={[{ value: '', label: t('import.leaveOut') }, ...CASHBOOK_TABLE.targets.map((target) => ({ value: target.id, label: target.label }))]}
                      onChange={(value) => setPlans((current) => (current ? current.map((p, i) => (i === index ? withMapping(p, column.key, value || null) : p)) : current))}
                    />
                  ))}
                </>
              ) : null}
            </Card>
          ))}

          <SwitchRow label={t('import.createCategories')} hint={t('import.createCategoriesHint')} value={createCategories} onValueChange={setCreateCategories} />

          {check ? (
            <Card>
              <Text variant="heading">{t('import.checked')}</Text>
              <Text>{t('import.ready', { count: check.counts.ready })}</Text>
              {check.readyTotals ? (
                <Row style={{ justifyContent: 'space-between' }}>
                  <Money value={check.readyTotals.moneyIn} currency={business.currency} tone="in" />
                  <Money value={-check.readyTotals.moneyOut} currency={business.currency} tone="out" />
                </Row>
              ) : null}
              {check.counts.duplicate > 0 ? <Text soft>{t('import.duplicates', { count: check.counts.duplicate })}</Text> : null}
              {check.counts.skipped > 0 ? <Text soft>{t('import.leftOut', { count: check.counts.skipped })}</Text> : null}
              {check.tooMany ? <ErrorNote message={check.tooMany} /> : null}
              {check.comparisons.map((c) => (
                <Note key={c.sheetName} tone={c.matches ? 'info' : 'warn'} message={c.matches ? t('import.totalsMatch') : t('import.totalsDiffer')} />
              ))}
              {check.counts.problem > 0 ? (
                <>
                  <Text color={p.rust}>{t('import.problems', { count: check.counts.problem })}</Text>
                  {check.problems.slice(0, SHOW_PROBLEMS).map((p) => (
                    <Text key={`${p.sheetName}-${p.rowNumber}`} variant="small">{t('import.row', { n: p.rowNumber })}: {p.message}</Text>
                  ))}
                </>
              ) : null}
            </Card>
          ) : (
            <Note tone="warn" message={t('import.nothingFound')} />
          )}

          <Button label={saving ? t('entry.saving') : t('import.addButton', { count: check?.counts.ready ?? 0 })} loading={saving} disabled={!check || check.ready.length === 0 || Boolean(check.tooMany)} onPress={() => void save()} />
          <Text variant="small" soft style={{ paddingBottom: space.lg }}>{t('import.allOrNothing')}</Text>
        </>
      ) : null}
    </Screen>
  )
}
