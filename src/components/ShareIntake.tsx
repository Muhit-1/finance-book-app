import { useRootNavigationState, useRouter } from 'expo-router'
import { useShareIntentContext } from 'expo-share-intent'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/lib/auth/AuthContext'
import { useBusiness } from '@/lib/BusinessContext'
import { decideShare, pickShared, sharedParams } from '@/lib/share-intake'
import { Sheet } from './Sheet'
import { Button, Note, Text } from './ui'

// Where "Share to Finance Books" lands. A spreadsheet opens Upload a sheet already chosen; a picture or a PDF asks
// whether to make a new entry with it as the receipt, or to read it as an invoice. Nothing is read or sent before the
// person chooses, and a share is forgotten as soon as it has been handled or dismissed.
export function ShareIntake() {
  const { t } = useTranslation()
  const router = useRouter()
  const navigationReady = Boolean(useRootNavigationState()?.key)
  const { status } = useAuth()
  const { business } = useBusiness()
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext()

  const decision = useMemo(
    () => (hasShareIntent ? decideShare(pickShared(shareIntent.files), business?.access) : null),
    [hasShareIntent, shareIntent, business?.access],
  )
  const ready = navigationReady && status === 'signedIn' && Boolean(business)

  // a text share, or nothing usable, is dropped; a spreadsheet goes straight to its screen
  useEffect(() => {
    if (!ready || !decision) return
    if (decision.type === 'ignore') {
      resetShareIntent()
    } else if (decision.type === 'openSheet') {
      router.push({ pathname: '/import/sheet', params: sharedParams(decision.item) })
      resetShareIntent()
    }
  }, [ready, decision, router, resetShareIntent])

  if (!ready || !decision) return null

  if (decision.type === 'message') {
    return (
      <Sheet visible onClose={() => resetShareIntent()} title={t('share.title')}>
        <Note tone="warn" message={t(`share.${decision.key}`)} />
      </Sheet>
    )
  }

  if (decision.type === 'chooseReceipt') {
    const { item, extra } = decision
    const go = (scan: boolean) => {
      router.push({ pathname: '/entry/new', params: sharedParams(item, scan) })
      resetShareIntent()
    }
    return (
      <Sheet visible onClose={() => resetShareIntent()} title={t('share.title')}>
        <Text>{item.name}</Text>
        {extra > 0 ? <Note message={t('share.onlyFirst')} /> : null}
        <Button label={t('share.asReceipt')} onPress={() => go(false)} />
        <Button kind="ghost" label={t('share.asInvoice')} onPress={() => go(true)} />
        <Text soft variant="small">
          {t('share.hint')}
        </Text>
      </Sheet>
    )
  }

  return null
}
