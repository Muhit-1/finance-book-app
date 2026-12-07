import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { MIN_TOUCH, radii, space, usePalette } from '@/lib/theme'
import { Sheet } from './Sheet'
import { Text } from './ui'

export interface Option<T extends string> {
  value: T
  label: string
  hint?: string
}

// A field that shows the chosen option and opens a sheet to pick another. For lists too long for chips
// (cash books, categories, tables, columns).
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  error,
}: {
  label: string
  value: T | undefined | null
  options: Option<T>[]
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  error?: string | null
}) {
  const p = usePalette()
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" soft>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: current?.label ?? placeholder ?? '' }}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{ minHeight: MIN_TOUCH, borderWidth: 1, borderColor: error ? p.rust : p.line, borderRadius: radii.control, paddingHorizontal: space.md, backgroundColor: p.card, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}
      >
        <Text color={current ? p.ink : p.inkSoft}>{current?.label ?? placeholder ?? ''}</Text>
      </Pressable>
      {error ? <Text variant="small" color={p.rust}>{error}</Text> : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        {options.map((o) => {
          const selected = o.value === value
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                onChange(o.value)
                setOpen(false)
              }}
              style={{ minHeight: MIN_TOUCH, borderRadius: radii.control, paddingHorizontal: space.md, justifyContent: 'center', backgroundColor: selected ? p.stampSoft : 'transparent', borderWidth: 1, borderColor: selected ? p.stamp : p.line }}
            >
              <Text color={selected ? p.stamp : p.ink}>{o.label}</Text>
              {o.hint ? <Text variant="small" soft>{o.hint}</Text> : null}
            </Pressable>
          )
        })}
      </Sheet>
    </View>
  )
}
