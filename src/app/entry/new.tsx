import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { EntryForm } from '@/components/EntryForm'

export default function NewEntry() {
  const { t } = useTranslation()
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('entry.title') }} />
      <EntryForm />
    </>
  )
}
