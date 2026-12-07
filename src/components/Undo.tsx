import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { radii, space, usePalette } from '@/lib/theme'
import { Text } from './ui'

// "Deleted · Undo": the delete waits a few seconds on the phone and is only sent when the person did not undo it.
// While it waits the item is hidden from lists (`hidden`). Closing the app inside those seconds cancels the delete
// (nothing is lost). Only one delete waits at a time: starting another sends the first one now.

export const UNDO_MS = 5000

interface Pending {
  id: string
  message: string
  commit: () => Promise<unknown>
}

interface UndoValue {
  /** ids hidden from lists while their delete waits */
  hidden: ReadonlySet<string>
  /** Hides `id` and deletes it for good after a pause unless undone. `onFailed` runs if the server refuses. */
  deleteWithUndo: (args: { id: string; message: string; commit: () => Promise<unknown>; onFailed?: (error: unknown) => void }) => void
  /** a short message at the bottom, gone after a few seconds ("Saved", "Waiting to be sent") */
  notify: (message: string) => void
}

const Ctx = createContext<UndoValue | null>(null)

export function useUndo(): UndoValue {
  const value = useContext(Ctx)
  if (!value) throw new Error('useUndo must be used inside UndoProvider')
  return value
}

export function UndoProvider({ children, delayMs = UNDO_MS }: { children: ReactNode; delayMs?: number }) {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const p = usePalette()
  const [pending, setPending] = useState<Pending | null>(null)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const failed = useRef<((error: unknown) => void) | undefined>(undefined)
  const current = useRef<Pending | null>(null)

  const finish = useCallback(async (item: Pending, onFailed?: (error: unknown) => void) => {
    try {
      await item.commit()
    } catch (error) {
      onFailed?.(error)
    } finally {
      setHidden((h) => {
        const next = new Set(h)
        next.delete(item.id)
        return next
      })
    }
  }, [])

  const flushPending = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const item = current.current
    if (item) {
      current.current = null
      setPending(null)
      void finish(item, failed.current)
    }
  }, [finish])

  const deleteWithUndo = useCallback<UndoValue['deleteWithUndo']>(
    ({ id, message, commit, onFailed }) => {
      flushPending()
      const item = { id, message, commit }
      current.current = item
      failed.current = onFailed
      setPending(item)
      setHidden((h) => new Set(h).add(id))
      timer.current = setTimeout(flushPending, delayMs)
    },
    [delayMs, flushPending],
  )

  const undo = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const item = current.current
    current.current = null
    setPending(null)
    if (item) {
      setHidden((h) => {
        const next = new Set(h)
        next.delete(item.id)
        return next
      })
    }
  }, [])

  const notify = useCallback((message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = setTimeout(() => setNotice(null), 3500)
  }, [])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      if (noticeTimer.current) clearTimeout(noticeTimer.current)
    },
    [],
  )

  const value = useMemo(() => ({ hidden, deleteWithUndo, notify }), [hidden, deleteWithUndo, notify])
  return (
    <Ctx.Provider value={value}>
      {children}
      {!pending && notice ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: insets.bottom + 72 }}>
          <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ backgroundColor: p.snack, borderRadius: radii.control, paddingHorizontal: space.lg, paddingVertical: space.md, elevation: 6 }}>
            <Text color={p.onSnack}>{notice}</Text>
          </View>
        </View>
      ) : null}
      {pending ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: insets.bottom + 72 }}>
          <View
            accessibilityRole="alert"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, backgroundColor: p.snack, borderRadius: radii.control, paddingHorizontal: space.lg, paddingVertical: space.md, elevation: 6 }}
          >
            <Text color={p.onSnack} style={{ flex: 1 }} numberOfLines={2}>{pending.message}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.undo')} onPress={undo} hitSlop={12}>
              <Text color={p.snackAction} style={{ fontWeight: '700' }}>{t('common.undo')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Ctx.Provider>
  )
}
