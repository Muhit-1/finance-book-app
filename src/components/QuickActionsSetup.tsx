import * as QuickActions from 'expo-quick-actions'
import { useQuickActionRouting } from 'expo-quick-actions/router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { canEditBooks } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'

// Long-press the app icon on the home screen: "Add entry" opens the new-entry form straight away. Only offered
// for a business where the person may add entries.
export function QuickActionsSetup() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const canAdd = Boolean(business && canEditBooks(business.access))
  useQuickActionRouting()

  useEffect(() => {
    const items = canAdd ? [{ id: 'add-entry', title: t('home.addEntry'), icon: 'add', params: { href: '/entry/new' } }] : []
    QuickActions.setItems(items).catch(() => undefined)
  }, [canAdd, t])

  return null
}
