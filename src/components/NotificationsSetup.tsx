import * as Notifications from 'expo-notifications'
import { useRouter, type Href } from 'expo-router'
import { useEffect } from 'react'
import { enablePush, hrefFromNotification, isPushOn } from '@/lib/push'

// Shows a notification that arrives while the app is open, takes the person to the right screen when they tap one,
// and quietly keeps this phone's notification address up to date if they switched notifications on earlier.
// (It lives in the tabs layout because it navigates.)
export function NotificationsSetup() {
  const router = useRouter()

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    })
  }, [])

  useEffect(() => {
    const open = (data: unknown) => {
      const href = hrefFromNotification(data)
      if (href) router.push(href as Href)
    }
    // the notification that opened the app from closed
    const last = Notifications.getLastNotificationResponse()
    if (last) open(last.notification.request.content.data)
    const sub = Notifications.addNotificationResponseReceivedListener((response) => open(response.notification.request.content.data))
    return () => sub.remove()
  }, [router])

  useEffect(() => {
    void isPushOn().then((on) => (on ? enablePush({ ask: false }) : undefined))
  }, [])

  return null
}
