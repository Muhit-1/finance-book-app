import AsyncStorage from '@react-native-async-storage/async-storage'
import * as LocalAuthentication from 'expo-local-authentication'
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, Platform, View } from 'react-native'
import { Button, Text } from '@/components/ui'
import { shouldLock } from './applock'
import { space, usePalette } from './theme'

// An optional lock: the phone's own fingerprint, face or PIN is asked for when the app is opened and when it comes
// back after being away for a while. Only a setting on this phone (nothing is sent anywhere).
const KEY = 'app-lock'

interface LockValue {
  /** can this phone do it at all */
  available: boolean
  enabled: boolean
  /** turns it on (after the phone's own check passes) or off */
  setEnabled: (on: boolean) => Promise<boolean>
}

const Ctx = createContext<LockValue | null>(null)

export function useAppLock(): LockValue {
  const value = useContext(Ctx)
  if (!value) throw new Error('useAppLock must be used inside AppLockProvider')
  return value
}

async function check(reason: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: undefined, disableDeviceFallback: false })
  return result.success
}

export function AppLockProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const p = usePalette()
  const [available, setAvailable] = useState(false)
  const [enabled, setEnabledState] = useState(false)
  const [ready, setReady] = useState(false)
  const [locked, setLocked] = useState(false)
  const backgroundedAt = useRef<number | null>(null)
  const coldStart = useRef(true)

  useEffect(() => {
    void (async () => {
      let on = false
      let can = false
      try {
        on = (await AsyncStorage.getItem(KEY)) === '1'
        can = Platform.OS !== 'web' && (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync())
      } catch {
        // no lock available
      }
      setAvailable(can)
      setEnabledState(on && can)
      setLocked(shouldLock({ enabled: on && can, coldStart: true, backgroundedAt: null, now: Date.now() }))
      coldStart.current = false
      setReady(true)
    })()
  }, [])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        if (backgroundedAt.current === null) backgroundedAt.current = Date.now()
      } else if (state === 'active') {
        if (shouldLock({ enabled, coldStart: false, backgroundedAt: backgroundedAt.current, now: Date.now() })) setLocked(true)
        backgroundedAt.current = null
      }
    })
    return () => sub.remove()
  }, [enabled])

  const unlock = useCallback(async () => {
    if (await check(t('security.prompt'))) setLocked(false)
  }, [t])

  const setEnabled = useCallback(
    async (on: boolean) => {
      if (on && !(await check(t('security.confirmPrompt')))) return false
      await AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => undefined)
      setEnabledState(on)
      return true
    },
    [t],
  )

  // With the lock on, the phone also hides the app in the recent-apps list and blocks screenshots (Android's secure flag).
  useEffect(() => {
    if (Platform.OS !== 'android') return
    void (enabled ? preventScreenCaptureAsync() : allowScreenCaptureAsync()).catch(() => undefined)
  }, [enabled])

  const value = useMemo(() => ({ available, enabled, setEnabled }), [available, enabled, setEnabled])
  if (ready && locked) {
    return (
      <Ctx.Provider value={value}>
        <View style={{ flex: 1, backgroundColor: p.paper, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl }}>
          <Text variant="title">{t('common.appName')}</Text>
          <Text soft style={{ textAlign: 'center' }}>{t('security.locked')}</Text>
          <Button label={t('security.unlock')} onPress={() => void unlock()} />
        </View>
      </Ctx.Provider>
    )
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
