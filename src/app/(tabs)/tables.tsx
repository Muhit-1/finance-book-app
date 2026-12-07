import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { ActionSheet, type ActionEntry } from '@/components/ActionSheet'
import { Sheet } from '@/components/Sheet'
import { useUndo } from '@/components/Undo'
import { WaitingNote } from '@/components/WaitingNote'
import { TableEditSheet } from '@/components/tables/TableEditSheet'
import { Button, Card, EmptyState, ErrorNote, Loading, Row, Screen, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useApplyTemplate, useCreateTable, useDeleteTable, useReorderTables, useTables, useTemplates } from '@/lib/api/tables'
import type { EngineTable } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { radii, usePalette } from '@/lib/theme'
import { Icon } from '@/components/Icon'

const BAD_NAME = /[{}[\]']/

export default function Tables() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { start } = useLocalSearchParams<{ start?: string }>()
  const { notify, deleteWithUndo } = useUndo()
  const { business } = useBusiness()
  const { data, error, isLoading, refetch, isRefetching } = useTables(business?.id)
  const { data: templates } = useTemplates(business?.id)
  const apply = useApplyTemplate(business?.id)
  const reorder = useReorderTables(business?.id)
  const remove = useDeleteTable(business?.id)
  // the Cash book has its own tab, and Invoices have theirs
  const tables = (data ?? []).filter((table) => table.kind === 'TABLE')
  const canCreate = tables.every((table) => table.canDesign)
  const [creating, setCreating] = useState(false)
  const [newMenu, setNewMenu] = useState(false)
  const [editing, setEditing] = useState<EngineTable | null>(null)
  const [menuFor, setMenuFor] = useState<EngineTable | null>(null)
  // Home and the Cash book send people here with the "New sheet" menu already open
  const showNewMenu = newMenu || (start === 'templates' && canCreate)

  function closeNewMenu() {
    setNewMenu(false)
    if (start) router.setParams({ start: undefined })
  }

  function move(index: number, by: -1 | 1) {
    const ids = tables.map((x) => x.id)
    const target = index + by
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    reorder.mutate(ids)
  }

  async function addTemplate(key: string) {
    try {
      const made = await apply.mutateAsync(key)
      notify(made.length > 1 ? t('sheets.addedMany', { count: made.length }) : t('sheets.added'))
      if (made[0]) router.push({ pathname: '/table/[id]', params: { id: made[0].id } })
    } catch (e) {
      notify(describeError(e, t))
    }
  }

  async function askDelete(table: EngineTable) {
    const yes = await confirm({ title: t('tablex.deleteAsk', { name: table.name }), message: t('tablex.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    deleteWithUndo({
      id: table.id,
      message: t('tablex.deleted'),
      commit: async () => {
        await remove.mutateAsync(table.id)
      },
      onFailed: (e) => notify(describeError(e, t)),
    })
  }

  const newItems: ActionEntry[] = [
    { label: t('sheets.blank'), hint: t('sheets.blankHint'), onPress: () => setCreating(true) },
    { heading: t('sheets.fromTemplate') },
    ...(templates ?? []).map((template) => ({ label: template.name, hint: template.description, onPress: () => void addTemplate(template.key) })),
    'separator',
    { label: t('sheets.upload'), hint: t('sheets.uploadHint'), onPress: () => router.push('/import/sheet') },
  ]

  function tableItems(table: EngineTable, index: number): ActionEntry[] {
    return [
      { label: t('sheets.rename'), onPress: () => setEditing(table) },
      { label: t('posting.title'), hint: table.rules.some((r) => r.enabled) ? t('sheets.on') : t('sheets.off'), onPress: () => router.push({ pathname: '/table/[id]/rules', params: { id: table.id } }) },
      { label: t('tablex.moveUp'), disabled: index === 0, onPress: () => move(index, -1) },
      { label: t('tablex.moveDown'), disabled: index === tables.length - 1, onPress: () => move(index, 1) },
      'separator',
      { label: t('sheets.delete'), danger: true, onPress: () => void askDelete(table) },
    ]
  }

  if (isLoading) return <Loading />
  return (
    <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
      <WaitingNote />
      {canCreate ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sheets.new')}
          onPress={() => setNewMenu(true)}
          style={{ minHeight: 48, borderRadius: radii.control, borderWidth: 1.5, borderColor: p.stamp, backgroundColor: p.stampSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Icon name="plus" size="lg" color={p.stamp} />
          <Text color={p.stamp} style={{ fontWeight: '700' }}>
            {t('sheets.new')}
          </Text>
        </Pressable>
      ) : null}
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data && tables.length === 0 ? <EmptyState title={t('tables.empty')} body={canCreate ? t('sheets.emptyBody') : t('tables.emptyBody')} /> : null}
      {tables.map((table) => (
        <Card key={table.id}>
          <Row>
            <Pressable
              style={{ flex: 1 }}
              accessibilityRole="button"
              accessibilityLabel={table.name}
              onPress={() => router.push({ pathname: '/table/[id]', params: { id: table.id } })}
              onLongPress={table.canDesign ? () => setMenuFor(table) : undefined}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: radii.round, backgroundColor: table.color ?? p.stamp }} />
                  <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{table.name}</Text>
                </View>
                <Text soft>
                  {table.rowCount} {table.rowCount === 1 ? t('tables.row') : t('tables.rows')}
                </Text>
              </Row>
              <Row>
                {table.rules.some((r) => r.enabled) ? <Text variant="small" color={p.brass}>{t('tables.postsToCashbook')}</Text> : null}
                {!table.canEdit ? <Text variant="small" soft>{t('tables.readOnly')}</Text> : null}
              </Row>
            </Pressable>
            {table.canDesign ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('sheets.menu', { name: table.name })}
                onPress={() => setMenuFor(table)}
                style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="dots" size="lg" />
              </Pressable>
            ) : null}
          </Row>
        </Card>
      ))}
      {business ? <NewTableSheet visible={creating} onClose={() => setCreating(false)} businessId={business.id} onCreated={(id) => router.push({ pathname: '/table/[id]', params: { id } })} /> : null}
      <ActionSheet visible={showNewMenu} onClose={closeNewMenu} title={t('sheets.new')} items={newItems} />
      <ActionSheet visible={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor?.name} items={menuFor ? tableItems(menuFor, tables.findIndex((x) => x.id === menuFor.id)) : []} />
      {business && editing ? <TableEditSheet visible onClose={() => setEditing(null)} businessId={business.id} table={editing} /> : null}
    </Screen>
  )
}

function NewTableSheet({ visible, onClose, businessId, onCreated }: { visible: boolean; onClose: () => void; businessId: string; onCreated: (id: string) => void }) {
  const { t } = useTranslation()
  const create = useCreateTable(businessId)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  async function submit() {
    const trimmed = name.trim()
    if (!trimmed) return setProblem(t('tablex.nameRequired'))
    if (trimmed.length > 60 || BAD_NAME.test(trimmed)) return setProblem(t('tablex.nameInvalid'))
    setProblem(null)
    try {
      const made = await create.mutateAsync({ name: trimmed })
      setName('')
      onClose()
      onCreated(made.id)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('tablex.new')}>
      <TextField label={t('common.name')} value={name} onChangeText={setName} maxLength={60} autoFocus />
      <Text variant="small" soft>{t('tablex.newHint')}</Text>
      {problem ? <ErrorNote message={problem} /> : null}
      <Button label={t('tablex.create')} loading={create.isPending} onPress={() => void submit()} />
    </Sheet>
  )
}
