import { Tabs } from 'expo-router/js-tabs'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Dock } from '@/components/Dock'
import { Icon, type IconName } from '@/components/Icon'
import { NotificationsSetup } from '@/components/NotificationsSetup'
import { QuickActionsSetup } from '@/components/QuickActionsSetup'
import { SyncSetup } from '@/components/SyncSetup'
import { canSeeBooks } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'
import { DockSpaceContext } from '@/lib/DockSpace'
import { dockGeometry } from '@/lib/layout'
import { usePalette } from '@/lib/theme'
import { useReduceMotion } from '@/lib/useReduceMotion'

const icon = (name: IconName) => {
  const TabIcon = ({ color }: { color: unknown }) => <Icon name={name} size="lg" color={String(color)} />
  return TabIcon
}

export default function TabsLayout() {
  const { t } = useTranslation()
  const p = usePalette()
  const { business } = useBusiness()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const reduce = useReduceMotion()
  // someone who was given only some tables sees the tables, not the books
  const books = !business || canSeeBooks(business.access)
  const geometry = dockGeometry(width, insets.bottom, books ? 5 : 2)
  return (
    <DockSpaceContext.Provider value={{ clearBottom: geometry.clearBottom, clearLeft: geometry.clearLeft }}>
      <QuickActionsSetup />
      <NotificationsSetup />
      <SyncSetup />
      <Tabs
        tabBar={(props) => <Dock {...props} />}
        screenOptions={{
          headerShown: false,
          // a page starts below the phone's status bar (the app draws edge to edge), and moves over for a side rail
          sceneStyle: { backgroundColor: p.paper, paddingTop: insets.top, paddingLeft: geometry.clearLeft },
          // tabs fade through (200 ms); the phone's "remove animations" setting turns it off
          animation: reduce ? 'none' : 'fade',
          transitionSpec: { animation: 'timing', config: { duration: 200 } },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t('tabs.home'), tabBarIcon: icon('home'), href: books ? undefined : null }} />
        <Tabs.Screen name="cashbook" options={{ title: t('tabs.cashbook'), tabBarIcon: icon('wallet'), href: books ? undefined : null }} />
        <Tabs.Screen name="tables" options={{ title: t('tabs.tables'), tabBarIcon: icon('table') }} />
        <Tabs.Screen name="invoices" options={{ title: t('tabs.invoices'), tabBarIcon: icon('file'), href: books ? undefined : null }} />
        <Tabs.Screen name="more" options={{ title: t('tabs.more'), tabBarIcon: icon('more') }} />
      </Tabs>
    </DockSpaceContext.Provider>
  )
}
