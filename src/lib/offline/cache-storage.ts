import AsyncStorage from '@react-native-async-storage/async-storage'
import { File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'
import { FileStorage, type FileLike } from './file-storage'

// Where the saved answers live: a file in the app's private folder on the phone (no size limit to speak of), and the
// browser's small store on the web preview.
export const cacheStorage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'> =
  Platform.OS === 'web'
    ? AsyncStorage
    : new FileStorage((name) => new File(Paths.document, name) as unknown as FileLike)

/** the key the first versions used in the small store; its contents are dropped once the file takes over */
/** the key of the saved answers (the whole copy of the books); removed from the phone when the person signs out */
export const QUERY_CACHE_KEY = 'books-query-cache-v2'

export const OLD_CACHE_KEY = 'books-query-cache'
