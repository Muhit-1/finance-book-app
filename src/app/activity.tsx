import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ActivityList } from '@/components/ActivityList'
import { Loading, Note, Screen } from '@/components/ui'
import { useBusiness } from '@/lib/BusinessContext'

// Who changed what in this business, newest first.
export default function Activity() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  if (!business) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('activity.title') }} />
      <Note message={t('activity.intro')} />
      <ActivityList businessId={business.id} />
    </Screen>
  )
}
