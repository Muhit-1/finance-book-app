import { Stack, useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ActivityList } from '@/components/ActivityList'
import { Loading, Screen } from '@/components/ui'
import { useBusiness } from '@/lib/BusinessContext'

// The history of one table, or of one row of it.
export default function TableHistory() {
  const { id, rowId } = useLocalSearchParams<{ id: string; rowId?: string }>()
  const { t } = useTranslation()
  const { business } = useBusiness()
  if (!business) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: rowId ? t('activity.rowHistory') : t('activity.tableHistory') }} />
      <ActivityList businessId={business.id} tableId={id} rowId={rowId} />
    </Screen>
  )
}
