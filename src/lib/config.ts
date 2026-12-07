import Constants from 'expo-constants'
import { Platform } from 'react-native'

// The Android emulator reaches the computer it runs on at 10.0.2.2; a browser at localhost.
const defaultApi = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000'

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? defaultApi).replace(/\/+$/, '')
// A release build talks to the server over https only (a build made without the address would otherwise fall back to a local one).
if (!__DEV__ && !API_URL.startsWith('https://')) throw new Error('EXPO_PUBLIC_API_URL must be an https address in a release build')
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0'
