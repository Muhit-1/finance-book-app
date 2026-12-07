import { useCallback, useEffect, useState } from 'react'
import { dismiss, wasDismissed } from './start'

/** Whether a prompt was closed on this phone: `null` while that is still being read (show nothing yet). */
export function useDismissed(key: string | undefined): [boolean | null, () => void] {
  const [closed, setClosed] = useState<boolean | null>(null)

  useEffect(() => {
    let alive = true
    if (!key) return
    void wasDismissed(key).then((value) => {
      if (alive) setClosed(value)
    })
    return () => {
      alive = false
    }
  }, [key])

  const close = useCallback(() => {
    setClosed(true)
    if (key) void dismiss(key)
  }, [key])

  return [closed, close]
}
