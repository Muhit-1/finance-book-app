import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { describeError } from '@/lib/api/client'
import { useInvoices, usePostingConfig, useSavePostingConfig } from '@/lib/api/invoices'
import type { InvoiceStatus, PostingConfig } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { formatMoney } from '@/lib/format'
import { POSTABLE_INVOICE_STATUSES, previewInvoices } from '@/lib/invoices'
import { Sheet } from './Sheet'
import { useUndo } from './Undo'
import { Button, Chip, ErrorNote, Note, Row, SwitchRow, Text } from './ui'

// "Posts to Cash book" for invoices: which invoices put their money in the Cash book, and when. The server
// adds or removes the entries in one go when this is saved.
export function PostingSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: saved } = usePostingConfig(business?.id)
  return (
    <Sheet visible={visible} onClose={onClose} title={t('posting.title')}>
      {visible && saved ? <PostingForm onClose={onClose} saved={saved} /> : null}
    </Sheet>
  )
}

function PostingForm({ onClose, saved }: { onClose: () => void; saved: PostingConfig }) {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data: invoices } = useInvoices(business?.id)
  const save = useSavePostingConfig(business?.id)
  const [config, setConfig] = useState<PostingConfig>(saved)
  const [problem, setProblem] = useState<string | null>(null)

  const preview = useMemo(() => previewInvoices(invoices ?? [], config.invoices.when), [invoices, config.invoices.when])
  const toggle = (status: InvoiceStatus) =>
    setConfig((c) => {
      const has = c.invoices.when.includes(status)
      return { invoices: { ...c.invoices, when: has ? c.invoices.when.filter((s) => s !== status) : [...c.invoices.when, status] } }
    })

  async function submit() {
    setProblem(null)
    if (config.invoices.on && config.invoices.when.length === 0) return setProblem(t('posting.pickOne'))
    try {
      const result = await save.mutateAsync(config)
      const { posted, removed } = result.changes.invoices
      notify(posted === 0 && removed === 0 ? t('common.saved') : t('posting.savedChanges', { posted, removed }))
      onClose()
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  return (
    <>
      <SwitchRow label={t('posting.on')} hint={t('posting.onHint')} value={config.invoices.on} onValueChange={(on) => setConfig((c) => ({ invoices: { ...c.invoices, on } }))} />
      {config.invoices.on ? (
        <>
          <Text variant="label" soft>{t('posting.when')}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {POSTABLE_INVOICE_STATUSES.map((status) => (
              <Chip key={status} label={t(`invoices.status_${status}`)} selected={config.invoices.when.includes(status)} onPress={() => toggle(status)} />
            ))}
          </Row>
          <Note message={t('posting.preview', { posting: preview.posting, of: preview.of, total: formatMoney(preview.total, business?.currency) })} />
          {preview.empty > 0 ? <Note tone="warn" message={t('posting.empty', { count: preview.empty })} /> : null}
        </>
      ) : null}
      {problem ? <ErrorNote message={problem} /> : null}
      <Button label={t('common.save')} loading={save.isPending} onPress={() => void submit()} />
    </>
  )
}
