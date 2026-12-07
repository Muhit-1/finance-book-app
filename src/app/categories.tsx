import { Stack } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { Button, Card, Chip, EmptyState, ErrorNote, Loading, Pill, Row, Screen, SectionTitle, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from '@/lib/api/categories'
import { useCategories } from '@/lib/api/hooks'
import type { Category, CategoryType } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { space, usePalette } from '@/lib/theme'

// Categories of money in and money out, with an optional group heading ("Overhead") the statement lists them under.
export default function Categories() {
  const { t } = useTranslation()
  const p = usePalette()
  const { business } = useBusiness()
  const { data, error, isLoading, refetch } = useCategories(business?.id)
  const create = useCreateCategory(business?.id)
  const update = useUpdateCategory(business?.id)
  const remove = useDeleteCategory(business?.id)
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<CategoryType>('EXPENSE')
  const [group, setGroup] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const sections = useMemo(() => {
    const out: { title: string; items: Category[] }[] = []
    for (const kind of ['INCOME', 'EXPENSE'] as const) {
      const items = (data ?? []).filter((c) => c.type === kind)
      const groups = new Map<string, Category[]>()
      for (const c of items) groups.set(c.groupName ?? '', [...(groups.get(c.groupName ?? '') ?? []), c])
      for (const [g, list] of groups) out.push({ title: `${kind === 'INCOME' ? t('cashbook.income') : t('cashbook.expense')}${g ? ` · ${g}` : ''}`, items: list })
    }
    return out
  }, [data, t])

  function open(target: Category | 'new') {
    setProblem(null)
    setEditing(target)
    if (target === 'new') {
      setName('')
      setType('EXPENSE')
      setGroup('')
    } else {
      setName(target.name)
      setType(target.type)
      setGroup(target.groupName ?? '')
    }
  }

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) return setProblem(t('categories.nameRequired'))
    setProblem(null)
    try {
      if (editing === 'new') await create.mutateAsync({ name: trimmed, type, groupName: group.trim() || null })
      else if (editing) await update.mutateAsync({ id: editing.id, name: trimmed, type, groupName: group.trim() || null })
      setEditing(null)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function askDelete(category: Category) {
    const yes = await confirm({ title: t('categories.deleteAsk', { name: category.name }), message: t('categories.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await remove.mutateAsync(category.id)
      setEditing(null)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  if (isLoading) return <Loading />
  const busy = create.isPending || update.isPending || remove.isPending
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('categories.title') }} />
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data && data.length === 0 ? <EmptyState title={t('categories.empty')} /> : null}
      {sections.map((section) => (
        <View key={section.title} style={{ gap: space.sm }}>
          <SectionTitle>{section.title}</SectionTitle>
          {section.items.map((c) => (
            <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name} disabled={c.isSystem} onPress={() => open(c)}>
              <Card>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={{ flex: 1 }}>{c.name}</Text>
                  {c.isSystem ? <Pill label={t('categories.automatic')} tone="warn" /> : <Text color={p.stamp}>{t('common.edit')}</Text>}
                </Row>
              </Card>
            </Pressable>
          ))}
        </View>
      ))}
      <Button label={t('categories.add')} onPress={() => open('new')} />

      <Sheet visible={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('categories.add') : t('categories.edit')}>
        <TextField label={t('categories.name')} value={name} onChangeText={setName} maxLength={120} autoFocus />
        <Row>
          <Chip label={t('cashbook.expense')} selected={type === 'EXPENSE'} onPress={() => setType('EXPENSE')} />
          <Chip label={t('cashbook.income')} selected={type === 'INCOME'} onPress={() => setType('INCOME')} />
        </Row>
        <TextField label={`${t('categories.group')} (${t('common.optional')})`} value={group} onChangeText={setGroup} maxLength={60} placeholder={t('categories.groupHint')} />
        {problem ? <ErrorNote message={problem} /> : null}
        <Button label={t('common.save')} loading={busy} onPress={() => void save()} />
        {editing && editing !== 'new' ? <Button kind="danger" label={t('common.delete')} onPress={() => void askDelete(editing)} /> : null}
      </Sheet>
    </Screen>
  )
}
