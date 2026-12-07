import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '@/components/Select'
import { Button, Chip, Row, Text, TextField } from '@/components/ui'
import type { TableField, ViewFilter } from '@/lib/api/types'
import { buildFilter, needsValue, opsFor, type FilterOp } from '@/lib/table-design'
import { usePalette } from '@/lib/theme'

// "Column / test / value": makes one filter. Used for the filters of a table and the conditions of a rule.
export function FilterAdder({ fields, onAdd, buttonLabel }: { fields: TableField[]; onAdd: (filter: ViewFilter) => void; buttonLabel: string }) {
  const { t } = useTranslation()
  const p = usePalette()
  const [fieldId, setFieldId] = useState<string>(fields[0]?.id ?? '')
  const [op, setOp] = useState<FilterOp>(fields[0] ? opsFor(fields[0])[0] : 'contains')
  const [text, setText] = useState('')
  const [ticked, setTicked] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)

  const field = fields.find((f) => f.id === fieldId)
  const ops = field ? opsFor(field) : []
  const options = field?.type === 'CHOICE' && Array.isArray(field.config.options) ? (field.config.options as string[]) : []

  function pickField(id: string) {
    setFieldId(id)
    const next = fields.find((f) => f.id === id)
    setOp(next ? opsFor(next)[0] : 'contains')
    setText('')
    setProblem(null)
  }

  function add() {
    if (!field) return
    const filter = buildFilter(field, op, text, ticked)
    if (!filter) return setProblem(t('filters.needValue'))
    setProblem(null)
    onAdd(filter)
    setText('')
  }

  return (
    <>
      <Select<string> label={t('filters.column')} value={fieldId} options={fields.map((f) => ({ value: f.id, label: f.name }))} onChange={pickField} />
      <Select<FilterOp> label={t('filters.test')} value={op} options={ops.map((o) => ({ value: o, label: t(`filters.op_${o}`) }))} onChange={setOp} />
      {field && needsValue(op) ? (
        field.type === 'TICK' ? (
          <Row>
            <Chip label={t('common.yes')} selected={ticked} onPress={() => setTicked(true)} />
            <Chip label={t('common.no')} selected={!ticked} onPress={() => setTicked(false)} />
          </Row>
        ) : field.type === 'CHOICE' && (op === 'eq' || op === 'ne') ? (
          <Row style={{ flexWrap: 'wrap' }}>
            {options.map((o) => (
              <Chip key={o} label={o} selected={text === o} onPress={() => setText(o)} />
            ))}
          </Row>
        ) : (
          <TextField
            label={t('filters.value')}
            value={text}
            onChangeText={setText}
            keyboardType={field.type === 'NUMBER' || field.type === 'MONEY' ? 'decimal-pad' : 'default'}
            placeholder={field.type === 'DATE' ? '2026-10-25' : op === 'in' || op === 'nin' ? t('filters.listHint') : undefined}
            autoCapitalize="none"
          />
        )
      ) : null}
      {problem ? <Text variant="small" color={p.rust}>{problem}</Text> : null}
      <Button kind="ghost" label={buttonLabel} onPress={add} />
    </>
  )
}
