import AsyncStorage from '@react-native-async-storage/async-storage'

// Where a brand-new business starts. The three ways in (bring a sheet, use a template, start blank) are shown once on
// Home. In the Cash book they are only one thin line that can be closed. Both are remembered on this phone only.

/** A business nobody has touched: at most one sheet of its own, nothing in it, and an empty Cash book. */
export function isFreshBusiness(tables: { kind: string; rowCount: number }[] | undefined): boolean {
  if (!tables) return false
  const own = tables.filter((t) => t.kind === 'TABLE')
  const ledgerRows = tables.find((t) => t.kind === 'LEDGER')?.rowCount ?? 0
  return own.length <= 1 && own.every((t) => t.rowCount === 0) && ledgerRows === 0
}

export const welcomeKey = (businessId: string) => `welcome:v2:${businessId}`
export const stripKey = (businessId: string) => `start-strip:v2:${businessId}`

export async function wasDismissed(key: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key)) === '1'
  } catch {
    return false
  }
}

export async function dismiss(key: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, '1')
  } catch {
    // it simply comes back next time
  }
}
