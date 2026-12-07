import { useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import { radii, usePalette } from '@/lib/theme'
import { Text } from './ui'

// Swipe a row to the left to delete it. Nothing is removed for good straight away: the caller hides the row and
// shows "Undo" for a few seconds (see Undo.tsx). A screen reader gets the same action from the row itself, since a
// swipe is not possible without sight.
export function SwipeRow({ children, onDelete, enabled = true }: { children: ReactNode; onDelete: () => void; enabled?: boolean }) {
  const { t } = useTranslation()
  const p = usePalette()
  const ref = useRef<SwipeableMethods | null>(null)
  if (!enabled) return <>{children}</>
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      rightThreshold={72}
      overshootRight={false}
      onSwipeableOpen={(direction) => {
        if (direction !== 'left' && direction !== 'right') return
        ref.current?.close()
        onDelete()
      }}
      renderRightActions={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.delete')}
          onPress={() => {
            ref.current?.close()
            onDelete()
          }}
          style={{ width: 96, backgroundColor: p.rust, borderRadius: radii.control, marginLeft: 8, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="label" color={p.onStamp}>{t('common.delete')}</Text>
        </Pressable>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  )
}
