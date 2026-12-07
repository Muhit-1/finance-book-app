import { FlashList } from '@shopify/flash-list'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { CashbookToolbar } from '@/components/CashbookToolbar'
import { EntryRow } from '@/components/EntryRow'
import { SkeletonList } from '@/components/Skeleton'
import { SwipeRow } from '@/components/SwipeRow'
import { useUndo } from '@/components/Undo'
import { WaitingNote } from '@/components/WaitingNote'
import { EmptyState, ErrorNote, Loading, Note } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useDeleteEntry } from '@/lib/api/entries'
import { useCashbook, useHome } from '@/lib/api/hooks'
import { useTables } from '@/lib/api/tables'
import type { CategoryType } from '@/lib/api/types'
import { canEditBooks } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'
import { offlineEntriesOptions } from '@/lib/offline/copy'
import { waitingEntries } from '@/lib/offline/describe'
import { filterEntries } from '@/lib/offline/local-query'
import { useOffline } from '@/lib/offline/OfflineProvider'
import { useDockSpace } from '@/lib/DockSpace'
import { space, usePalette } from '@/lib/theme'
import { useDebounced } from '@/lib/useDebounced'
import { usePerfMark } from '@/lib/usePerfMark'
import { Fab } from '@/components/Fab'

export default function Cashbook() {
  const dock = useDockSpace()
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { business } = useBusiness()
  const { hidden, deleteWithUndo, notify } = useUndo()
  const removeEntry = useDeleteEntry(business?.id)
  const { items: queued, online } = useOffline()
  const { data: home } = useHome(business?.id)
  const { data: tables } = useTables(business?.id)
  const [q, setQ] = useState('')
  const [type, setType] = useState<CategoryType | undefined>(undefined)
  const [accountId, setAccountId] = useState<string | undefined>(undefined)
  // the server is asked only after a short pause in typing
  const applied = useDebounced(q)
  const filter = useMemo(() => ({ q: applied, type, accountId }), [applied, type, accountId])
  const { data, error, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, refetch, isRefetching } = useCashbook(
    business?.id,
    filter,
  )
  usePerfMark('openCashbook', !isLoading)
  const filtering = Boolean(applied || type || accountId)
  // no answer for this search and no connection: answer it from the phone's full copy (read only; it never fetches)
  const copy = useInfiniteQuery({ ...offlineEntriesOptions(business?.id), enabled: false })
  const fromCopy = !data && (!online || Boolean(error)) && Boolean(copy.data)
  const items = useMemo(() => {
    const source = fromCopy ? filterEntries(copy.data?.pages.flatMap((page) => page.items) ?? [], filter) : (data?.pages.flatMap((page) => page.items) ?? [])
    const loaded = source
      .filter((entry) => !hidden.has(entry.id))
      .map((entry) => ({ ...entry, waiting: false }))
    // entries made with no connection come first, marked, until they are sent (not while a search or filter is on)
    const waiting =
      !filtering && business ? waitingEntries(queued, business.id).map((entry) => ({ ...entry, waiting: true })) : []
    return [...(waiting as typeof loaded), ...loaded]
  }, [data, copy.data, fromCopy, filter, hidden, queued, business, filtering])
  const accounts = home?.accounts ?? []

  return (
    <View style={{ flex: 1, backgroundColor: p.paper }}>
      <View style={{ padding: space.lg, gap: space.sm }}>
        <WaitingNote />
        {business ? (
          <CashbookToolbar
            businessId={business.id}
            access={business.access}
            currency={business.currency}
            q={q}
            onSearch={setQ}
            filter={{ type, accountId }}
            onFilter={(next) => {
              setType(next.type)
              setAccountId(next.accountId)
            }}
            accounts={accounts}
            totals={home?.balance}
            tables={tables}
          />
        ) : null}
      </View>

      {fromCopy ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
          <Note message={t('offline.fromCopy')} />
        </View>
      ) : null}

      {isLoading && !fromCopy ? (
        <SkeletonList />
      ) : error && items.length === 0 && !fromCopy ? (
        <View style={{ padding: space.lg }}>
          <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(entry) => entry.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: dock.clearBottom + 72 }}
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          renderItem={({ item }) => {
            const locked = 'invoiceId' in item ? Boolean(item.invoiceId || item.ruleId) : false
            const canDelete = !item.waiting && !locked && Boolean(business && canEditBooks(business.access))
            const remove = () =>
              deleteWithUndo({
                id: item.id,
                message: t('entry.deleted'),
                commit: () => removeEntry.mutateAsync(item.id),
                onFailed: (e) => notify(describeError(e, t)),
              })
            return (
              <SwipeRow enabled={canDelete} onDelete={remove}>
                <EntryRow
                  entry={{ ...item, locked }}
                  currency={business?.currency ?? 'BDT'}
                  waiting={item.waiting}
                  onDelete={canDelete ? remove : undefined}
                  onPress={
                    item.waiting
                      ? () => router.push('/waiting')
                      : () => router.push({ pathname: '/entry/[id]', params: { id: item.id } })
                  }
                />
              </SwipeRow>
            )
          }}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
          }}
          onEndReachedThreshold={0.6}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          ListEmptyComponent={<EmptyState title={filtering ? t('cashbook.emptySearch') : t('cashbook.empty')} />}
          ListFooterComponent={isFetchingNextPage ? <Loading /> : null}
        />
      )}

      {business && canEditBooks(business.access) ? (
        <Fab label={t('home.addEntry')} onPress={() => router.push('/entry/new')} />
      ) : null}
    </View>
  )
}
