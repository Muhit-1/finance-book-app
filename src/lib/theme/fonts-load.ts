import { MONO, SANS } from './fonts'

// The font files, loaded once at start (app/_layout.tsx, useFonts). Single files, not the packages' index: the index
// would pull in every weight and italic of both families and make the app several megabytes bigger.
export const FONT_FILES: Record<string, number> = {
  [SANS.regular]: require('@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf'),
  [SANS.medium]: require('@expo-google-fonts/ibm-plex-sans/500Medium/IBMPlexSans_500Medium.ttf'),
  [SANS.semibold]: require('@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf'),
  [SANS.bold]: require('@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.ttf'),
  [MONO.regular]: require('@expo-google-fonts/ibm-plex-mono/400Regular/IBMPlexMono_400Regular.ttf'),
  [MONO.medium]: require('@expo-google-fonts/ibm-plex-mono/500Medium/IBMPlexMono_500Medium.ttf'),
}
