import { FlashList } from '@shopify/flash-list'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { ActionSheet, type ActionEntry } from '@/components/ActionSheet'
import { PostingSheet } from '@/components/PostingSheet'
import { SearchField } from '@/components/SearchField'
import { SkeletonList } from '@/components/Skeleton'
import { useUndo } from '@/components/Undo'
import { Card, Chip, EmptyState, ErrorNote, Money, Pill, Row, Text } from '@/components/ui'
import { canEditBooks } from '@/lib/access'
import { describeError } from '@/lib/api/client'
import { useDeleteInvoice, useInvoices, useUpdateInvoiceStatus } from '@/lib/api/invoices'
import type { Invoice, InvoiceStatus } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { formatDay } from '@/lib/format'
import { filterInvoices, statusCounts, visibleTabs, type StatusFilter } from '@/lib/invoices-list'
import { isInvoiceDeletable, isInvoiceEditable, NEXT_STATUSES, outstanding, STATUS_TONE } from '@/lib/invoices'
import { useDockSpace } from '@/lib/DockSpace'
import { MIN_TOUCH, space, usePalette } from '@/lib/theme'
import { Fab } from '@/components/Fab'
import { Icon } from '@/components/Icon'

// The invoices of a business: one line to search, one line of status tabs with their counts, and one ⋮ on each
// invoice for what can be done to it. Things that are not about one invoice (Clients, Posts to Cash book) are under More.
export default function Invoices() {
  const dock = useDockSpace()
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { notify } = useUndo()
  const { business } = useBusiness()
  const { data, error, isLoading, refetch, isRefetching } = useInvoices(business?.id)
  const setStatus = useUpdateInvoiceStatus(business?.id)
  const remove = useDeleteInvoice(business?.id)
  const [status, setFilter] = useState<StatusFilter>('ALL')
  const [q, setQ] = useState('')
  const [posting, setPosting] = useState(false)
  const [more, setMore] = useState(false)
  const [menuFor, setMenuFor] = useState<Invoice | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const currency = business?.currency ?? 'BDT'
  const canEdit = Boolean(business && canEditBooks(business.access))
  const counts = useMemo(() => statusCounts(data ?? []), [data])
  const tabs = useMemo(() => visibleTabs(counts), [counts])
  const shown = useMemo(() => filterInvoices(data ?? [], status, q), [data, status, q])
  const filtering = status !== 'ALL' || q.trim() !== ''

  async function changeStatus(invoice: Invoice, next: InvoiceStatus) {
    setProblem(null)
    try {
      await setStatus.mutateAsync({ id: invoice.id, status: next })
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function askDelete(invoice: Invoice) {
    const yes = await confirm({ title: t('invoices.deleteAsk', { number: invoice.number }), message: t('invoices.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await remove.mutateAsync(invoice.id)
      notify(t('invoices.deleted'))
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  const open = (invoice: Invoice) => router.push({ pathname: '/invoices/[id]', params: { id: invoice.id } })

  // what can be done to one invoice, the same list as on its own page
  function rowActions(invoice: Invoice): ActionEntry[] {
    const items: ActionEntry[] = [{ label: t('invoices.open'), onPress: () => open(invoice) }]
    if (!canEdit) return items
    if (isInvoiceEditable(invoice.status)) items.push({ label: t('common.edit'), onPress: () => router.push({ pathname: '/invoices/form', params: { id: invoice.id } }) })
    const moves = NEXT_STATUSES[invoice.status]
    if (moves.length > 0) {
      items.push('separator', { heading: t('invoices.markHeading') })
      for (const move of moves) items.push({ label: t(`invoices.action_${move}`), onPress: () => void changeStatus(invoice, move) })
    }
    if (isInvoiceDeletable(invoice.status)) items.push('separator', { label: t('common.delete'), danger: true, onPress: () => void askDelete(invoice) })
    return items
  }

  const moreItems: ActionEntry[] = [{ label: t('invoices.clients'), onPress: () => router.push('/clients') }]
  if (canEdit) moreItems.push({ label: t('posting.title'), onPress: () => setPosting(true) })

  return (
    <View style={{ flex: 1, backgroundColor: p.paper }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.sm }}>
        <Row>
          <SearchField label={t('invoices.search')} value={q} onChangeText={setQ} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('invoices.more')} onPress={() => setMore(true)} style={{ width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="dots" size="lg" />
          </Pressable>
        </Row>
        <View accessibilityLabel={t('invoices.statusTabs')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {tabs.map((tab) => (
            <Chip key={tab.value} label={`${tab.value === 'ALL' ? t('common.all') : t(`invoices.status_${tab.value}`)} ${counts[tab.value]}`} selected={status === tab.value} onPress={() => setFilter(tab.value)} />
          ))}
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="small" soft>
            {t('invoices.outstanding')}
          </Text>
          <Money value={outstanding(data ?? [])} currency={currency} />
        </Row>
        {problem ? <ErrorNote message={problem} /> : null}
      </View>

      {isLoading ? (
        <SkeletonList />
      ) : error && !data ? (
        <View style={{ padding: space.lg }}>
          <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
        </View>
      ) : (
        <FlashList
          data={shown}
          keyExtractor={(invoice) => invoice.id}
          contentContainerStyle={{ padding: space.lg, paddingBottom: dock.clearBottom + 72 }}
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          renderItem={({ item }) => (
            <Card style={{ paddingVertical: space.md }}>
              <Row>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('invoices.number')} ${item.number}, ${item.client.name}`}
                  onPress={() => open(item)}
                  style={{ flex: 1, gap: 2 }}
                >
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="heading">#{item.number}</Text>
                    <Pill label={t(`invoices.status_${item.status}`)} tone={STATUS_TONE[item.status]} />
                  </Row>
                  <Text numberOfLines={1}>{item.client.name}</Text>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="small" soft>
                      {t('invoices.due')} {formatDay(item.dueDate)}
                    </Text>
                    <Money value={item.total} currency={currency} />
                  </Row>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t('invoices.rowActions', { number: item.number })} onPress={() => setMenuFor(item)} style={{ width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="dots" size="md" color={p.inkSoft} />
                </Pressable>
              </Row>
            </Card>
          )}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          ListEmptyComponent={filtering ? <EmptyState title={t('invoices.noMatch')} /> : <EmptyState title={t('invoices.empty')} body={canEdit ? t('invoices.emptyBody') : undefined} />}
        />
      )}

      {canEdit ? (
        <Fab label={t('invoices.new')} onPress={() => router.push('/invoices/form')} />
      ) : null}

      <ActionSheet visible={more} onClose={() => setMore(false)} title={t('invoices.moreTitle')} items={moreItems} />
      <ActionSheet visible={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor ? `#${menuFor.number}` : undefined} items={menuFor ? rowActions(menuFor) : []} />
      <PostingSheet visible={posting} onClose={() => setPosting(false)} />
    </View>
  )
}
