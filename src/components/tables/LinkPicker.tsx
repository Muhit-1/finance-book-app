import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { Button, ErrorNote, Loading, Row, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useTableRows, useTables } from '@/lib/api/tables'
import type { TableField } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { rowLabel } from '@/lib/table-form'
import { MIN_TOUCH, radii, space, usePalette } from '@/lib/theme'
import { useDebounced } from '@/lib/useDebounced'

// Choose the row (or rows) a link column points at, from the table it links to.
export function LinkPicker({ field, value, onChange, error }: { field: TableField; value: string[]; onChange: (ids: string[]) => void; error?: string | null }) {
  const { t } = useTranslation()
  const p = usePalette()
  const { business } = useBusiness()
  const { data: tables } = useTables(business?.id)
  const target = tables?.find((x) => x.id === field.config.targetTableId)
  const multiple = field.config.multiple === true
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const applied = useDebounced(q)
  const { data, error: loadError, isLoading } = useTableRows(open ? business?.id : undefined, target?.id, { q: applied })
  const currency = business?.currency ?? 'BDT'
  const rows = data?.pages.flatMap((page) => page.rows) ?? []
  // the names of the rows already chosen (they may not be on the first page of the picker)
  const known = new Map(rows.map((r) => [r.id, target ? rowLabel(target, r, currency) : r.id]))

  function toggle(id: string) {
    if (multiple) onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
    else {
      onChange(value.includes(id) ? [] : [id])
      setOpen(false)
    }
  }

  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" soft>{field.name}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={field.name}
        onPress={() => setOpen(true)}
        style={{ minHeight: MIN_TOUCH, borderWidth: 1, borderColor: error ? p.rust : p.line, borderRadius: radii.control, paddingHorizontal: space.md, justifyContent: 'center', backgroundColor: p.card }}
      >
        <Text color={value.length ? p.ink : p.inkSoft}>{value.length ? value.map((id) => known.get(id) ?? t('rows.linked')).join(', ') : t('rows.chooseLink', { table: target?.name ?? '' })}</Text>
      </Pressable>
      {error ? <Text variant="small" color={p.rust}>{error}</Text> : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title={target?.name ?? field.name}>
        <TextField label={t('common.search')} value={q} onChangeText={setQ} />
        {isLoading ? <Loading /> : null}
        {loadError ? <ErrorNote message={describeError(loadError, t)} /> : null}
        {!isLoading && rows.length === 0 ? <Text soft>{t('tables.noRows')}</Text> : null}
        {rows.map((r) => {
          const selected = value.includes(r.id)
          return (
            <Pressable
              key={r.id}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={{ selected, checked: selected }}
              onPress={() => toggle(r.id)}
              style={{ minHeight: MIN_TOUCH, borderRadius: radii.control, paddingHorizontal: space.md, justifyContent: 'center', borderWidth: 1, borderColor: selected ? p.stamp : p.line, backgroundColor: selected ? p.stampSoft : 'transparent' }}
            >
              <Text color={selected ? p.stamp : p.ink}>{known.get(r.id)}</Text>
            </Pressable>
          )
        })}
        {value.length > 0 ? (
          <Row>
            <Button kind="ghost" label={t('common.clear')} onPress={() => onChange([])} />
          </Row>
        ) : null}
      </Sheet>
    </View>
  )
}
