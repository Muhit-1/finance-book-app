import { useQueryClient } from '@tanstack/react-query'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useUndo } from '@/components/Undo'
import { Button, Card, ErrorNote, Loading, Money, Row, Screen, SectionTitle, SwitchRow, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useHome } from '@/lib/api/hooks'
import { invalidateData } from '@/lib/api/invalidate'
import { importSheet, undoImport, type ImportReport } from '@/lib/api/tables'
import { useBusiness } from '@/lib/BusinessContext'
import { CASHBOOK_TABLE, type CashbookImportRow } from '@/lib/import/cashbook-import'
import { checkPlans, planSheets, type TableCheck } from '@/lib/import/import-plan'
import type { CommitResult } from '@/lib/import/paste-import'
import { useCashbookRunner } from '@/lib/import/useCashbookRunner'
import { checkWorkbookFile, fileExtension } from '@/lib/import/workbook'
import { explainFormula } from '@/lib/import/xl/explain'
import { readCsv, readXl, type XSheet } from '@/lib/import/xl/read'
import type { Analysis, AnalyzedTable } from '@/lib/import/xl/xl-analyze'
import { buildPlan, type ImportPlanOut } from '@/lib/import/xl/xl-plan'
import { analyzeSheets } from '@/lib/import/xl/xl-pipeline'
import { sheetGrid } from '@/lib/import/xl/xl-rules'
import { chooseSpreadsheet, readSheetFile, type SheetResult } from '@/lib/pick'
import { readSharedParams, type SharedParams } from '@/lib/share-intake'
import { newId } from '@/lib/uuid'
import { space, usePalette } from '@/lib/theme'

const TABLES = [CASHBOOK_TABLE]

// Upload a workbook, see what it becomes (tables, formulas, links, posting rules, and whether the numbers agree with
// your file), create it all in one step, and take it back in one step. Formulas are read as text, never run; macros
// are refused. The server builds the plan once as a rehearsal for the check and then takes it back.
export default function ImportSheet() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data: home } = useHome(business?.id)
  const accountId = home?.accounts[0]?.id
  const runner = useCashbookRunner(business?.id, accountId)

  const [step, setStep] = useState<'choose' | 'review' | 'done'>('choose')
  const [loading, setLoading] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const [sheets, setSheets] = useState<XSheet[]>([])
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [include, setInclude] = useState<Record<string, boolean>>({})
  const [includeLedger, setIncludeLedger] = useState(true)
  const [checked, setChecked] = useState<{ plan: ImportPlanOut; report: ImportReport | null; error: string | null } | null>(null)
  const [creating, setCreating] = useState(false)
  const [done, setDone] = useState<{ report: ImportReport; ledger: CommitResult | null } | null>(null)

  function choose() {
    return load(chooseSpreadsheet())
  }

  async function load(pending: Promise<SheetResult>) {
    setProblem(null)
    setLoading(true)
    try {
      const picked = await pending
      if ('cancelled' in picked) return
      if ('failed' in picked) return setProblem(t('import.fileFailed'))
      const { name, size, bytes } = picked.sheet
      const refused = checkWorkbookFile({ name, size }, bytes)
      if (refused) return setProblem(refused)
      const result = fileExtension(name) === 'xlsx' ? readXl(await import('xlsx'), bytes) : readCsv(new TextDecoder().decode(bytes), name)
      if (!result.ok) return setProblem(result.message)
      const found = analyzeSheets(result.sheets)
      if (found.tables.length === 0 && found.ledgerSheets.length === 0) return setProblem(t('import.noTables'))
      setFileName(name)
      setSheets(result.sheets)
      setAnalysis(found)
      setInclude(Object.fromEntries(found.tables.map((x) => [x.name, x.include])))
      setStep('review')
    } catch {
      setProblem(t('import.fileFailed'))
    } finally {
      setLoading(false)
    }
  }

  // a workbook shared from another app (Files, Gmail, WhatsApp) opens here already chosen
  const sharedParams = useLocalSearchParams<SharedParams>()
  const sharedFile = useMemo(() => readSharedParams(sharedParams), [sharedParams])
  const sharedUri = sharedFile?.kind === 'sheet' ? sharedFile.uri : undefined
  useEffect(() => {
    if (!sharedFile || sharedFile.kind !== 'sheet') return
    const timer = setTimeout(() => void load(readSheetFile(sharedFile.uri, sharedFile.name, sharedFile.size)), 0)
    return () => clearTimeout(timer)
    // only when a different file was shared
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedUri])

  const plan = useMemo(() => (analysis ? buildPlan(analysis, include) : null), [analysis, include])

  // The rehearsal on the server, a moment after the choices stop changing.
  useEffect(() => {
    if (step !== 'review' || !plan || plan.tables.length === 0 || !business) return
    let stale = false
    const timer = setTimeout(() => {
      importSheet(business.id, plan, true)
        .then((report) => !stale && setChecked({ plan, report, error: null }))
        .catch((e) => !stale && setChecked({ plan, report: null, error: describeError(e, t) }))
    }, 450)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [business, plan, step, t])

  const current = checked && checked.plan === plan ? checked : null
  const report = current?.report ?? null
  const reportError = current?.error ?? null
  const checking = Boolean(plan && plan.tables.length > 0 && !current)

  // The ledger sheets go to the Cash book through the same checks as a paste.
  const ledgerCheck = useMemo<TableCheck | null>(() => {
    if (!analysis || !runner || analysis.ledgerSheets.length === 0 || !includeLedger) return null
    const grids = sheets.filter((s) => analysis.ledgerSheets.includes(s.name)).map(sheetGrid)
    return checkPlans(planSheets(grids, TABLES), TABLES, { cashbook: runner }, { createCategories: true })[0] ?? null
  }, [analysis, sheets, includeLedger, runner])

  async function create() {
    if (!plan || !business) return
    setCreating(true)
    setProblem(null)
    let created: ImportReport | null = null
    try {
      created = await importSheet(business.id, { ...plan, importBatchId: newId() }, false)
      let ledger: CommitResult | null = null
      if (ledgerCheck && ledgerCheck.ready.length > 0 && runner) ledger = await runner.commit(ledgerCheck.ready as CashbookImportRow[], { createCategories: true })
      invalidateData(queryClient)
      setDone({ report: created, ledger })
      setStep('done')
    } catch (e) {
      // all or nothing: the tables go again if the Cash book part failed
      if (created) await undoImport(business.id, created.importBatchId).catch(() => undefined)
      setProblem(`${describeError(e, t)} ${t('import.nothingAdded')}`)
    } finally {
      setCreating(false)
    }
  }

  async function undo() {
    if (!done || !business) return
    setCreating(true)
    const results = await Promise.allSettled([undoImport(business.id, done.report.importBatchId), done.ledger && runner ? runner.undo(done.ledger.batchId) : Promise.resolve()])
    setCreating(false)
    invalidateData(queryClient)
    if (results.every((r) => r.status === 'fulfilled')) {
      notify(t('import.sheetUndone'))
      router.back()
    } else setProblem(t('import.undoFailed'))
  }

  if (!business) return <Loading />
  const totalTables = plan?.tables.length ?? 0
  const nothing = totalTables === 0 && !(ledgerCheck && ledgerCheck.ready.length > 0)

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('import.sheetTitle') }} />
      {step === 'choose' ? (
        <>
          <Card>
            <Text variant="heading">{t('import.chooseSheet')}</Text>
            <Text soft>{t('import.sheetIntro')}</Text>
            <Button label={loading ? t('import.reading') : t('import.chooseFile')} loading={loading} onPress={() => void choose()} />
          </Card>
          {problem ? <ErrorNote message={problem} /> : null}
        </>
      ) : null}

      {step === 'review' && analysis ? (
        <>
          <Text soft>{t('import.fileSummary', { name: fileName, sheets: sheets.length, formulas: analysis.formulaCells, converted: analysis.convertedCells })}</Text>

          {analysis.ledgerSheets.length > 0 ? (
            <Card>
              <SwitchRow label={t('import.cashbookToo')} hint={t('import.fromSheets', { names: analysis.ledgerSheets.join(', ') })} value={includeLedger} onValueChange={setIncludeLedger} />
              {includeLedger && !runner ? <Loading /> : null}
              {ledgerCheck ? (
                <>
                  <Text>{t('import.ready', { count: ledgerCheck.counts.ready })}</Text>
                  {ledgerCheck.readyTotals ? (
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Money value={ledgerCheck.readyTotals.moneyIn} currency={business.currency} tone="in" variant="small" />
                      <Money value={-ledgerCheck.readyTotals.moneyOut} currency={business.currency} tone="out" variant="small" />
                    </Row>
                  ) : null}
                  {ledgerCheck.counts.duplicate > 0 ? <Text variant="small" soft>{t('import.duplicates', { count: ledgerCheck.counts.duplicate })}</Text> : null}
                  {ledgerCheck.counts.problem > 0 ? <Text variant="small" color={p.rust}>{t('import.problems', { count: ledgerCheck.counts.problem })}</Text> : null}
                  {ledgerCheck.problems.slice(0, 3).map((x) => (
                    <Text key={`${x.sheetName}-${x.rowNumber}`} variant="small">{t('import.row', { n: x.rowNumber })}: {x.message}</Text>
                  ))}
                </>
              ) : null}
            </Card>
          ) : null}

          {analysis.tables.map((table) => (
            <TableCard key={table.name} table={table} on={include[table.name] ?? table.include} onToggle={(on) => setInclude((cur) => ({ ...cur, [table.name]: on }))} />
          ))}
          {analysis.skipped.length > 0 ? <Text variant="small" soft>{t('import.leftOutSheets', { list: analysis.skipped.map((x) => `${x.sheet} (${x.reason.toLowerCase()})`).join(' · ') })}</Text> : null}

          <SectionTitle>{t('import.checkedAgainst')}</SectionTitle>
          <Card>
            {nothing ? (
              <Text soft>{t('import.switchOn')}</Text>
            ) : checking && !report ? (
              <Text soft>{t('columns.checking')}</Text>
            ) : reportError ? (
              <Text color={p.rust}>{reportError}</Text>
            ) : report && totalTables > 0 ? (
              <View style={{ gap: space.xs }}>
                {report.formulas.checked > 0 ? (
                  <Text color={report.formulas.differ === 0 ? p.green : undefined}>{t('import.formulasMatch', { matched: report.formulas.matched, checked: report.formulas.checked })}{report.formulas.differ > 0 ? ` ${t('import.formulasDiffer', { count: report.formulas.differ })}` : ''}</Text>
                ) : (
                  <Text soft>{t('import.noFormulas')}</Text>
                )}
                {report.formulas.samples.slice(0, 5).map((s, i) => (
                  <Text key={i} variant="small" color={p.rust}>{t('import.sampleDiffers', { table: s.table, column: s.column, row: s.row, expected: String(s.expected ?? ''), got: String(s.got ?? '') })}</Text>
                ))}
                {report.links.linked > 0 ? <Text>{t('import.linksMade', { count: report.links.linked })}</Text> : null}
                {report.links.unlinked > 0 ? <Text color={p.brass}>{t('import.linksMissing', { count: report.links.unlinked, names: report.links.samples.slice(0, 3).map((s) => `“${s.value}”`).join(', ') })}</Text> : null}
                {report.dropped.count > 0 ? <Text color={p.brass}>{t('import.dropped', { count: report.dropped.count })}</Text> : null}
                {report.rules.map((r) => (
                  <Text key={r.table}>{t('import.rulePosts', { table: r.table, posting: r.posting, of: r.of })}</Text>
                ))}
              </View>
            ) : null}
          </Card>

          {problem ? <ErrorNote message={problem} /> : null}
          <Button label={creating ? t('import.creating') : t('import.createTables')} loading={creating} disabled={nothing || checking || Boolean(reportError)} onPress={() => void create()} />
          <Button kind="ghost" label={t('import.anotherFile')} onPress={() => setStep('choose')} />
        </>
      ) : null}

      {step === 'done' && done ? (
        <>
          <Card>
            <Text variant="heading">{t('import.ready2')}</Text>
            <Text>{t('import.doneSummary', { tables: done.report.tables.length, checked: done.report.formulas.checked })}{done.ledger ? ` ${t('import.doneLedger', { count: done.ledger.created })}` : ''}{done.report.posted > 0 ? ` ${t('import.donePosted', { count: done.report.posted })}` : ''}</Text>
            <Text soft>{t('import.undoHint')}</Text>
          </Card>
          {problem ? <ErrorNote message={problem} /> : null}
          <Button kind="ghost" label={t('import.undoAll')} loading={creating} onPress={() => void undo()} />
          <Button
            label={t('import.openTables')}
            onPress={() => {
              const first = done.report.tables[0]?.id
              if (first) router.replace({ pathname: '/table/[id]', params: { id: first } })
              else router.replace('/tables')
            }}
          />
        </>
      ) : null}
    </Screen>
  )
}

function TableCard({ table, on, onToggle }: { table: AnalyzedTable; on: boolean; onToggle: (on: boolean) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const formulas = table.columns.filter((c) => c.type === 'FORMULA').length
  return (
    <Card style={on ? undefined : { opacity: 0.7 }}>
      <SwitchRow label={table.name} hint={t('import.tableSummary', { rows: table.rows.length, columns: table.columns.length, formulas, fnRows: table.fnRows.length })} value={on} onValueChange={onToggle} />
      {table.note ? <Text variant="small" soft>{table.note}</Text> : null}
      {table.rule ? <Text variant="small">{t('import.postsToCashbook')}</Text> : null}
      <Button kind="ghost" label={open ? t('import.hideColumns') : t('import.showColumns')} onPress={() => setOpen(!open)} />
      {open ? (
        <View style={{ gap: space.xs }}>
          {table.columns.map((c) => (
            <View key={c.key}>
              <Text>{c.name} <Text soft variant="small">{t(`columns.type_${c.type}`)}</Text></Text>
              {c.type === 'FORMULA' ? <Text variant="small" soft>{explainFormula(c.formula ?? '')}</Text> : null}
              {c.notConverted ? <Text variant="small">{t('import.keptAsValues', { why: c.notConverted })}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  )
}
