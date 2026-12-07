import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'
import { clampZoom, parseZoom } from './zoom'

/** A zoom level that is remembered on the phone under `key`. */
export function useZoomPref(key: string): [number, (zoom: number) => void] {
  const [zoom, setZoomState] = useState(1)

  useEffect(() => {
    let alive = true
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (alive) setZoomState(parseZoom(raw))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [key])

  const setZoom = useCallback(
    (next: number) => {
      const value = clampZoom(next)
      setZoomState(value)
      void AsyncStorage.setItem(key, String(value)).catch(() => undefined)
    },
    [key],
  )
  return [zoom, setZoom]
}
