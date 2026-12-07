import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'
import { Platform } from 'react-native'
import { registerDevice, removeDevice, type Device as DeviceRow } from './api/devices'

// Notifications: overdue invoices and "something was shared with you". The phone gets an Expo push token, which is
// sent to our server; the server sends the messages through Expo's push service. Nothing is registered until the
// person switches notifications on, and the phone is taken off the list on sign-out.

const KEY_TOKEN = 'push-token'
const KEY_DEVICE = 'push-device-id'

/** where a tapped notification may take the person: our own screens only, never an address from the message */
const ALLOWED_HREFS = new Set(['/', '/invoices', '/cashbook', '/tables', '/business/switch', '/waiting', '/support'])

export function hrefFromNotification(data: unknown): string | null {
  const href = (data as { href?: unknown } | null | undefined)?.href
  return typeof href === 'string' && ALLOWED_HREFS.has(href) ? href : null
}

export type PushStatus = { status: 'on'; device: DeviceRow } | { status: 'denied' } | { status: 'unavailable' } | { status: 'no_project' } | { status: 'failed' }

function projectId(): string | undefined {
  const eas = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
  return eas?.projectId ?? Constants.easConfig?.projectId
}

export async function isPushOn(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY_TOKEN).catch(() => null)) !== null
}

export async function pushDeviceId(): Promise<string | null> {
  return AsyncStorage.getItem(KEY_DEVICE).catch(() => null)
}

/** Asks for permission (when allowed to ask), gets this phone's address and registers it with the server. */
export async function enablePush(opts: { ask: boolean }): Promise<PushStatus> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return { status: 'unavailable' }
  if (!Device.isDevice) return { status: 'unavailable' }
  const id = projectId()
  if (!id) return { status: 'no_project' }
  try {
    await Notifications.setNotificationChannelAsync('default', { name: 'Finance Books', importance: AndroidImportance.DEFAULT })
    let permission = await Notifications.getPermissionsAsync()
    if (!permission.granted && opts.ask) permission = await Notifications.requestPermissionsAsync()
    if (!permission.granted) return { status: 'denied' }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id })
    const name = [Device.manufacturer, Device.modelName].filter(Boolean).join(' ').slice(0, 80) || undefined
    const device = await registerDevice({ token, platform: Platform.OS, deviceName: name })
    await AsyncStorage.multiSet([[KEY_TOKEN, token], [KEY_DEVICE, device.id]])
    return { status: 'on', device }
  } catch {
    return { status: 'failed' }
  }
}

/** Switches notifications off for this phone: the server forgets the address. */
export async function disablePush(): Promise<void> {
  const token = await AsyncStorage.getItem(KEY_TOKEN).catch(() => null)
  if (token) await removeDevice(token).catch(() => undefined)
  await AsyncStorage.multiRemove([KEY_TOKEN, KEY_DEVICE]).catch(() => undefined)
}
