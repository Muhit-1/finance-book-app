import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { useUndo } from '@/components/Undo'
import { Button, ErrorNote, Row, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useDeleteTable, useUpdateTable } from '@/lib/api/tables'
import type { EngineTable } from '@/lib/api/types'
import { confirm } from '@/lib/confirm'
import { radii, usePalette } from '@/lib/theme'

export const TABLE_COLORS = ['#1c6dd0', '#1a8a4c', '#c8384f', '#7a5c14', '#7b3fb8', '#d9822b', '#0e8a8a', '#5b6b82']

const BAD_NAME = /[{}[\]']/

// Rename a table, give it a colour, or delete it (it can be brought back for a few seconds, and from the Trash).
export function TableEditSheet({ visible, onClose, businessId, table, onDeleted }: { visible: boolean; onClose: () => void; businessId: string; table: EngineTable; onDeleted?: () => void }) {
  const { t } = useTranslation()
  return (
    <Sheet visible={visible} onClose={onClose} title={t('tablex.editTitle')}>
      {visible ? <TableEditForm onClose={onClose} businessId={businessId} table={table} onDeleted={onDeleted} /> : null}
    </Sheet>
  )
}

function TableEditForm({ onClose, businessId, table, onDeleted }: { onClose: () => void; businessId: string; table: EngineTable; onDeleted?: () => void }) {
  const { t } = useTranslation()
  const p = usePalette()
  const { deleteWithUndo, notify } = useUndo()
  const update = useUpdateTable(businessId)
  const remove = useDeleteTable(businessId)
  const [name, setName] = useState(table.name)
  const [color, setColor] = useState<string | null>(table.color)
  const [problem, setProblem] = useState<string | null>(null)

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) return setProblem(t('tablex.nameRequired'))
    if (trimmed.length > 60 || BAD_NAME.test(trimmed)) return setProblem(t('tablex.nameInvalid'))
    setProblem(null)
    try {
      await update.mutateAsync({ id: table.id, name: trimmed, color })
      onClose()
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function askDelete() {
    const yes = await confirm({ title: t('tablex.deleteAsk', { name: table.name }), message: t('tablex.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    onClose()
    deleteWithUndo({
      id: table.id,
      message: t('tablex.deleted'),
      commit: async () => {
        await remove.mutateAsync(table.id)
      },
      onFailed: (e) => notify(describeError(e, t)),
    })
    onDeleted?.()
  }

  return (
    <>
      <TextField label={t('common.name')} value={name} onChangeText={setName} maxLength={60} />
      <Text variant="label" soft>{t('tablex.color')}</Text>
      <Row style={{ flexWrap: 'wrap' }}>
        {TABLE_COLORS.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityLabel={c}
            accessibilityState={{ selected: color === c }}
            onPress={() => setColor(color === c ? null : c)}
            style={{ width: 40, height: 40, borderRadius: radii.round, backgroundColor: c, borderWidth: color === c ? 3 : 1, borderColor: color === c ? p.ink : p.line }}
          />
        ))}
      </Row>
      {problem ? <ErrorNote message={problem} /> : null}
      <Button label={t('common.save')} loading={update.isPending} onPress={() => void save()} />
      {table.canDesign ? <Button kind="danger" label={t('tablex.delete')} onPress={() => void askDelete()} /> : null}
    </>
  )
}
