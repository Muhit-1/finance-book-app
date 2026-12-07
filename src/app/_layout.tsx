import AsyncStorage from '@react-native-async-storage/async-storage'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { Redirect, Stack, useSegments, type ErrorBoundaryProps } from 'expo-router'
import { useFonts } from 'expo-font'
import { ShareIntentProvider } from 'expo-share-intent'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ShareIntake } from '@/components/ShareIntake'
import { UndoProvider } from '@/components/Undo'
import { Button, EmptyState, Loading } from '@/components/ui'
import { ApiError, onUpdateRequired } from '@/lib/api/client'
import { AuthProvider, useAuth } from '@/lib/auth/AuthContext'
import { AppLockProvider } from '@/lib/AppLockProvider'
import { BusinessProvider } from '@/lib/BusinessContext'
import { APP_VERSION } from '@/lib/config'
import { cacheStorage, OLD_CACHE_KEY, QUERY_CACHE_KEY } from '@/lib/offline/cache-storage'
import { OfflineProvider } from '@/lib/offline/OfflineProvider'
import { installGlobalHandler, logError } from '@/lib/errorlog'
import { fontFor, ThemeProvider, type, usePalette, useTheme } from '@/lib/theme'
import { FONT_FILES } from '@/lib/theme/fonts-load'
import { useReduceMotion } from '@/lib/useReduceMotion'
// starts the English texts: without this import every word shows as its key (signIn.title ...)
import '@/lib/i18n'

// The splash stays up until the two typefaces are ready, so no screen is ever drawn in a stand-in font.
void SplashScreen.preventAutoHideAsync().catch(() => undefined)

const DAY = 24 * 60 * 60 * 1000
// the phone's copy of the books is kept this long, so recent screens and tables open with no connection
const KEEP = 14 * DAY

// Cached answers make every screen open at once, even with no network. They are kept for two weeks and thrown away
// when the app version changes (the shapes may have changed with it).
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: KEEP,
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
})
// The saved answers go to a file (the whole copy of the books can be several megabytes). Writes are spread out: the
// whole cache is written each time, so not on every small change.
const persister = createAsyncStoragePersister({ storage: cacheStorage, key: QUERY_CACHE_KEY, throttleTime: 3000 })

// A signed-out person sees only the sign-in screen; a signed-in one never sees it.
function Gate({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const segments = useSegments()
  const first = segments[0] as string | undefined
  if (status === 'loading') return <Loading />
  if (status === 'signedOut' && first !== 'sign-in') return <Redirect href="/sign-in" />
  if (status === 'signedIn' && first === 'sign-in') return <Redirect href="/" />
  return <>{children}</>
}

function UpdateRequired() {
  const { t } = useTranslation()
  const p = usePalette()
  return (
    <View style={{ flex: 1, backgroundColor: p.paper, justifyContent: 'center' }}>
      <EmptyState
        title={t('update.title')}
        body={t('update.body')}
        action={<Button label={t('common.retry')} onPress={() => undefined} kind="ghost" />}
      />
    </View>
  )
}

// The status bar icons follow the app's own look (not the phone's), and the window behind the app is the page colour, so
// the phone's bars never show a black or white strip around it.
function ThemedStatusBar() {
  const { scheme, palette } = useTheme()
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.paper).catch(() => undefined)
  }, [palette.paper])
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
}

// Every page slides in from the right and a modal rises from the bottom (native, so it stays smooth on a slow phone).
// The header is flat in the page colour. "Remove animations" on the phone turns the moves off.
function ThemedStack() {
  const p = usePalette()
  const reduce = useReduceMotion()
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reduce ? 'none' : 'slide_from_right',
        contentStyle: { backgroundColor: p.paper },
        headerStyle: { backgroundColor: p.paper },
        headerTintColor: p.ink,
        headerTitleStyle: { fontSize: type.heading.size, fontFamily: fontFor('700'), color: p.ink },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
      <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
      <Stack.Screen name="entry/new" options={{ presentation: 'modal', animation: reduce ? 'none' : 'slide_from_bottom' }} />
      <Stack.Screen name="business/switch" options={{ presentation: 'modal', animation: reduce ? 'none' : 'slide_from_bottom' }} />
      <Stack.Screen name="table/[id]" options={{ headerShown: true, title: '' }} />
    </Stack>
  )
}

export default function RootLayout() {
  const [updateNeeded, setUpdateNeeded] = useState(false)
  const [fontsReady, fontError] = useFonts(FONT_FILES)
  const ready = fontsReady || fontError !== null

  useEffect(() => {
    void AsyncStorage.removeItem(OLD_CACHE_KEY).catch(() => undefined)
    installGlobalHandler()
    return onUpdateRequired(() => setUpdateNeeded(true))
  }, [])

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined)
  }, [ready])

  // (a font that fails to load would leave the system font, never a blank app)
  if (!ready) return null

  return (
    <ThemeProvider>
    <ShareIntentProvider options={{ disabled: Platform.OS !== 'android' }}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AppLockProvider>
            <PersistQueryClientProvider
              client={queryClient}
              persistOptions={{ persister, maxAge: KEEP, buster: APP_VERSION }}
            >
              <AuthProvider>
                <OfflineProvider>
                  <UndoProvider>
                    <BusinessProvider>
                      <ThemedStatusBar />
                      {updateNeeded ? (
                        <UpdateRequired />
                      ) : (
                        <Gate>
                          <ShareIntake />
                          <ThemedStack />
                        </Gate>
                      )}
                    </BusinessProvider>
                  </UndoProvider>
                </OfflineProvider>
              </AuthProvider>
            </PersistQueryClientProvider>
          </AppLockProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ShareIntentProvider>
    </ThemeProvider>
  )
}

// A screen that crashes shows this instead of a blank page; the problem goes to the log on the phone.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation()
  const p = usePalette()
  useEffect(() => {
    void logError('screen', error)
  }, [error])
  return (
    <View style={{ flex: 1, backgroundColor: p.paper, justifyContent: 'center' }}>
      <EmptyState
        title={t('problems.crashTitle')}
        body={t('problems.crashBody')}
        action={<Button label={t('common.retry')} onPress={() => void retry()} />}
      />
    </View>
  )
}
