import { FlashList } from '@shopify/flash-list'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, useWindowDimensions, View } from 'react-native'
import { ActionSheet, type ActionEntry } from '@/components/ActionSheet'
import { PostingLine } from '@/components/PostingLine'
import { SearchField } from '@/components/SearchField'
import { SkeletonList } from '@/components/Skeleton'
import { SwipeRow } from '@/components/SwipeRow'
import { useUndo } from '@/components/Undo'
import { WaitingNote } from '@/components/WaitingNote'
import { FilterSheet, filterText, type Sort } from '@/components/tables/FilterSheet'
import { TableEditSheet } from '@/components/tables/TableEditSheet'
import { TableGrid } from '@/components/tables/TableGrid'
import { Button, Card, EmptyState, ErrorNote, Loading, Note, Row, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useBulkDeleteRows, useBulkUpdateRows, useDeleteRow, useDuplicateTable, useTableRows, useTables, useTableSummary } from '@/lib/api/tables'
import type { EngineRow, TableField, ViewFilter } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { searchRows } from '@/lib/offline/local-query'
import { useOffline } from '@/lib/offline/OfflineProvider'
import { buildBulkSet, bulkSetFields, bulkSetOptions, toggleId } from '@/lib/row-tools'
import { cardLines, valueText } from '@/lib/table-cards'
import { isWide } from '@/lib/table-grid'
import { radii, space, usePalette } from '@/lib/theme'
import { useDebounced } from '@/lib/useDebounced'
import { usePerfMark } from '@/lib/usePerfMark'
import { Fab } from '@/components/Fab'
import { Icon } from '@/components/Icon'
import { IconButton } from '@/components/IconButton'

export default function TableScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { business } = useBusiness()
  const { width } = useWindowDimensions()
  const { hidden, deleteWithUndo, notify } = useUndo()
  const { online } = useOffline()
  const removeRow = useDeleteRow(business?.id, id)
  const bulkDelete = useBulkDeleteRows(business?.id, id)
  const duplicate = useDuplicateTable(business?.id)
  const [showCopy, setShowCopy] = useState(false)
  const bulkUpdate = useBulkUpdateRows(business?.id, id)
  const { data: tables, isLoading: tablesLoading } = useTables(business?.id)
  const table = tables?.find((x) => x.id === id)

  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<ViewFilter[]>([])
  const [sort, setSort] = useState<Sort | null>(null)
  const [viewId, setViewId] = useState<string | undefined>(undefined)
  const [showFilters, setShowFilters] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  // several rows picked (long press), the menu of one row, and the two steps of "set a column for all of them"
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [menuRow, setMenuRow] = useState<EngineRow | null>(null)
  const [pickColumn, setPickColumn] = useState(false)
  const [settingField, setSettingField] = useState<TableField | null>(null)
  const applied = useDebounced(q)
  const { data, error, isLoading, refetch, isRefetching, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useTableRows(business?.id, id, {
      q: applied,
      viewId,
      filters: viewId ? undefined : filters,
      sort: viewId ? undefined : sort?.fieldId,
      dir: viewId ? undefined : sort?.dir,
    })
  const { data: summary } = useTableSummary(business?.id, id, Boolean(table?.fnRows?.length))
  usePerfMark('openTable', !isLoading && !tablesLoading)
  const currency = business?.currency ?? 'BDT'
  // a search or filter that was never asked while online, and no connection now: show the phone's copy of the whole
  // table, searched on the phone (filters and sorting need the server)
  const whole = useTableRows(business?.id, id, {}, false)
  const fromCopy = !data && (!online || Boolean(error)) && Boolean(whole.data)
  const rows = useMemo(() => {
    const source = fromCopy ? whole.data?.pages.flatMap((page) => page.rows) ?? [] : (data?.pages.flatMap((page) => page.rows) ?? [])
    const found = fromCopy && table ? searchRows(table, source, applied, currency) : source
    return found.filter((r) => !hidden.has(r.id))
  }, [data, whole.data, fromCopy, table, applied, currency, hidden])

  if (tablesLoading || !business) return <Loading />
  if (!table) return <EmptyState title={t('tablex.notFound')} />
  const fields = table.fields

  const chosenView = table.views?.find((v) => v.id === viewId)
  const filtering = filters.length > 0 || sort !== null || Boolean(viewId)
  const filterCount = filters.length + (sort ? 1 : 0) + (viewId ? 1 : 0)
  const go = (pathname: '/table/[id]/columns' | '/table/[id]/rules' | '/table/[id]/footer' | '/table/[id]/history') => router.push({ pathname, params: { id: table.id } })
  // what a person may do with the sheet itself; design (columns, rules, summary rows) only where the grant allows
  const menuItems: ActionEntry[] = [
    { label: t('activity.tableHistory'), onPress: () => go('/table/[id]/history') },
    ...(table.canDesign
      ? ([
          { label: t('tablex.columns'), onPress: () => go('/table/[id]/columns') },
          { label: t('posting.title'), hint: table.rules.some((r) => r.enabled) ? t('sheets.on') : t('sheets.off'), onPress: () => go('/table/[id]/rules') },
          { label: t('tablex.totals'), onPress: () => go('/table/[id]/footer') },
          { label: t('tablecopy.menu'), onPress: () => setShowCopy(true) },
          'separator',
          { label: t('tablex.renameOrDelete'), onPress: () => setShowEdit(true) },
        ] as ActionEntry[])
      : [{ heading: t('tablex.noDesign') } as ActionEntry]),
  ]
  async function copyTable(withRows: boolean) {
    try {
      const made = await duplicate.mutateAsync({ id, withRows })
      notify(made.skippedColumns && made.skippedColumns.length > 0 ? t('tablecopy.skipped', { list: made.skippedColumns.join(', ') }) : t('tablecopy.done', { name: made.name }))
      router.replace({ pathname: '/table/[id]', params: { id: made.id } })
    } catch (e) {
      notify(describeError(e, t))
    }
  }
  const picking = picked.size > 0
  const removeOne = (row: EngineRow) =>
    deleteWithUndo({
      id: row.id,
      message: t('rows.deleted'),
      commit: () => removeRow.mutateAsync(row.id),
      onFailed: (e) => notify(describeError(e, t)),
    })
  const goRow = (params: { rowId?: string; copyOf?: string; beforeRowId?: string; afterRowId?: string }) => router.push({ pathname: '/table/[id]/row', params: { id: table.id, ...params } })
  const rowMenuItems: ActionEntry[] = menuRow
    ? [
        { label: table.canEdit ? t('rowtools.edit') : t('common.open'), onPress: () => goRow({ rowId: menuRow.id }) },
        ...(table.canEdit
          ? ([
              { label: t('rowtools.above'), onPress: () => goRow({ beforeRowId: menuRow.id }) },
              { label: t('rowtools.below'), onPress: () => goRow({ afterRowId: menuRow.id }) },
              { label: t('rowtools.duplicate'), onPress: () => goRow({ copyOf: menuRow.id }) },
              'separator',
              { label: t('rowtools.delete'), danger: true, onPress: () => removeOne(menuRow) },
            ] as ActionEntry[])
          : []),
      ]
    : []
  const setFields = bulkSetFields(fields)
  async function deletePicked() {
    const ids = [...picked]
    try {
      await bulkDelete.mutateAsync(ids)
      setPicked(new Set())
      notify(t('rowtools.deletedMany', { count: ids.length }))
    } catch (e) {
      notify(describeError(e, t))
    }
  }
  async function setPickedTo(field: TableField, value: unknown) {
    const updates = buildBulkSet(picked, rows, field.id, value)
    try {
      await bulkUpdate.mutateAsync(updates)
      setPicked(new Set())
      notify(t('rowtools.setDone', { count: updates.length }))
    } catch (e) {
      notify(describeError(e, t))
    }
  }
  // wide screens, and a sheet with nothing in it, are drawn as a sheet; a narrow screen with rows gets cards
  const showGrid = isWide(width) || (rows.length === 0 && !applied && !filtering)

  return (
    <View style={{ flex: 1, backgroundColor: p.paper }}>
      <Stack.Screen
        options={{
          title: table.name,
          headerRight: () => (
            <IconButton name="dots" label={t('tablex.menu')} onPress={() => setShowMenu(true)} />
          ),
        }}
      />
      <View style={{ padding: space.lg, gap: space.sm }}>
        <WaitingNote />
        <PostingLine businessId={business.id} table={table} currency={currency} rows={rows} canEdit={table.canEdit} />
        <Row>
          <SearchField label={t('common.search')} value={q} onChangeText={setQ} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filterCount > 0 ? `${t('filters.title')} (${filterCount})` : t('filters.title')}
            onPress={() => setShowFilters(true)}
            style={{ minHeight: 48, paddingHorizontal: space.md, borderRadius: radii.control, borderWidth: 1, borderColor: filterCount > 0 ? p.stamp : p.line, backgroundColor: filterCount > 0 ? p.stampSoft : p.card, justifyContent: 'center' }}
          >
            <Text variant="label" color={filterCount > 0 ? p.stamp : p.ink}>
              {t('filters.title')}
              {filterCount > 0 ? ` · ${filterCount}` : ''}
            </Text>
          </Pressable>
          <IconButton name="dots" label={t('tablex.menu')} onPress={() => setShowMenu(true)} />
        </Row>
        {filtering ? (
          <Row>
            <Text variant="small" soft style={{ flex: 1 }} numberOfLines={2}>
              {[chosenView?.name, ...filters.map((f) => filterText(f, fields, t)), sort ? `${fields.find((f) => f.id === sort.fieldId)?.name ?? ''} ${sort.dir === 'asc' ? '↑' : '↓'}` : null].filter(Boolean).join(' · ')}
            </Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => {
                setViewId(undefined)
                setFilters([])
                setSort(null)
              }}
            >
              <Text variant="small" color={p.stamp} style={{ textDecorationLine: 'underline' }}>
                {t('filters.clearAll')}
              </Text>
            </Pressable>
          </Row>
        ) : null}
        {picking ? (
          <Row style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <Text variant="label" accessibilityLiveRegion="polite">{t('rowtools.selected', { count: picked.size })}</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              {setFields.length > 0 ? <Button kind="ghost" label={t('rowtools.set')} onPress={() => setPickColumn(true)} /> : null}
              <Button kind="danger" label={t('rowtools.deleteMany')} loading={bulkDelete.isPending} onPress={() => void deletePicked()} />
              <Button kind="ghost" label={t('rowtools.cancel')} onPress={() => setPicked(new Set())} />
            </Row>
          </Row>
        ) : null}
      </View>

      {fromCopy ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
          <Note tone={filters.length > 0 || sort !== null || viewId ? 'warn' : 'info'} message={filters.length > 0 || sort !== null || viewId ? t('offline.fromCopyFilters') : t('offline.fromCopy')} />
        </View>
      ) : null}

      {isLoading && rows.length === 0 && !fromCopy ? (
        <SkeletonList />
      ) : error && rows.length === 0 && !fromCopy ? (
        <View style={{ padding: space.lg }}>
          <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
        </View>
      ) : showGrid ? (
        <TableGrid
          table={table}
          rows={rows}
          summary={summary}
          currency={currency}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          onEnd={() => {
            if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
          }}
          onOpen={(row) => router.push({ pathname: '/table/[id]/row', params: { id: table.id, rowId: row.id } })}
          onAdd={table.canEdit ? () => router.push({ pathname: '/table/[id]/row', params: { id: table.id } }) : undefined}
          onSummary={table.canDesign ? () => router.push({ pathname: '/table/[id]/footer', params: { id: table.id } }) : undefined}
        />
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 96 }}
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          renderItem={({ item }) => {
            const card = cardLines(table, item, currency)
            const remove = () => removeOne(item)
            const isPicked = picked.has(item.id)
            return (
              <SwipeRow enabled={table.canEdit && !picking} onDelete={remove}>
                <View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isPicked }}
                  accessibilityLabel={card.title}
                  accessibilityActions={table.canEdit ? [{ name: 'delete', label: t('common.delete') }] : undefined}
                  onAccessibilityAction={(event) => {
                    if (event.nativeEvent.actionName === 'delete') remove()
                  }}
                  onPress={() => (picking ? setPicked((cur) => toggleId(cur, item.id)) : router.push({ pathname: '/table/[id]/row', params: { id: table.id, rowId: item.id } }))}
                  onLongPress={table.canEdit ? () => setPicked((cur) => toggleId(cur, item.id)) : undefined}
                >
                  <Card style={isPicked ? { borderColor: p.stamp, borderWidth: 2, backgroundColor: p.stampSoft } : undefined}>
                    <Text variant="heading" numberOfLines={2}>
                      {card.title}
                    </Text>
                    {card.lines.map((line) => (
                      <View
                        key={line.id}
                        style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}
                      >
                        <Text soft variant="small">
                          {line.name}
                        </Text>
                        <Text style={{ flexShrink: 1, textAlign: 'right' }} variant="small">
                          {line.text}
                        </Text>
                      </View>
                    ))}
                  </Card>
                </Pressable>
                {!picking ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t('rowtools.menu')}: ${card.title}`} onPress={() => setMenuRow(item)} hitSlop={6} style={{ position: 'absolute', right: 2, top: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="dots" size="md" color={p.inkSoft} />
                  </Pressable>
                ) : null}
                </View>
              </SwipeRow>
            )
          }}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
          }}
          onEndReachedThreshold={0.6}
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          ListEmptyComponent={
            <EmptyState title={applied || filtering ? t('cashbook.emptySearch') : t('tables.noRows')} />
          }
          ListFooterComponent={
            <View style={{ gap: space.sm, paddingTop: space.md }}>
              {isFetchingNextPage ? <Loading /> : null}
              {summary?.rows.map((fn) => (
                <Card key={fn.id} style={{ borderColor: p.brass }}>
                  <Text variant="label" color={p.brass}>
                    Σ {fn.label}
                  </Text>
                  {fields
                    .filter((f) => fn.cells[f.id])
                    .map((f) => {
                      const cell = fn.cells[f.id]
                      return (
                        <View
                          key={f.id}
                          style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}
                        >
                          <Text soft variant="small">
                            {f.name}
                          </Text>
                          <Text variant="small">{cell.e ? cell.e : valueText(f, cell.v, currency)}</Text>
                        </View>
                      )
                    })}
                </Card>
              ))}
              {table.canDesign ? (
                <Button
                  kind="ghost"
                  label={`Σ ${(table.fnRows ?? []).length === 0 ? t('tablex.addSummary') : t('tablex.changeSummary')}`}
                  onPress={() => router.push({ pathname: '/table/[id]/footer', params: { id: table.id } })}
                />
              ) : null}
            </View>
          }
        />
      )}

      {table.canEdit ? (
        <Fab label={t('tablex.addRow')} onPress={() => router.push({ pathname: '/table/[id]/row', params: { id: table.id } })} />
      ) : null}

      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        businessId={business.id}
        table={table}
        filters={filters}
        sort={sort}
        activeViewId={chosenView?.id}
        onPickView={(id) => {
          setViewId(id)
          setFilters([])
          setSort(null)
        }}
        onChange={(next) => {
          setViewId(undefined)
          setFilters(next.filters)
          setSort(next.sort)
        }}
      />
      <ActionSheet visible={showMenu} onClose={() => setShowMenu(false)} title={table.name} items={menuItems} />
      <ActionSheet
        visible={showCopy}
        onClose={() => setShowCopy(false)}
        title={t('tablecopy.title', { name: table.name })}
        items={[
          { label: t('tablecopy.withRows'), onPress: () => void copyTable(true) },
          { label: t('tablecopy.withoutRows'), onPress: () => void copyTable(false) },
        ]}
      />
      <ActionSheet visible={menuRow !== null} onClose={() => setMenuRow(null)} title={menuRow ? `#${menuRow.number}` : undefined} items={rowMenuItems} />
      <ActionSheet
        visible={pickColumn}
        onClose={() => setPickColumn(false)}
        title={t('rowtools.setWhich')}
        items={setFields.map((f) => ({ label: f.name, onPress: () => setSettingField(f) }))}
      />
      <ActionSheet
        visible={settingField !== null}
        onClose={() => setSettingField(null)}
        title={settingField ? t('rowtools.setTo', { name: settingField.name }) : undefined}
        items={settingField ? bulkSetOptions(settingField).map((o) => ({ label: o.label, onPress: () => void setPickedTo(settingField, o.value) })) : []}
      />
      <TableEditSheet
        visible={showEdit}
        onClose={() => setShowEdit(false)}
        businessId={business.id}
        table={table}
        onDeleted={() => router.back()}
      />
    </View>
  )
}
