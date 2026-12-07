import { randomUUID } from 'expo-crypto'

/** a random id; used as the Idempotency-Key of a create and as the id of a waiting item */
export function newId(): string {
  // the platform's own generator first (Hermes, browsers and Node have one), then the native module
  const platform = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (typeof platform?.randomUUID === 'function') {
    try {
      return platform.randomUUID()
    } catch {
      // fall through
    }
  }
  try {
    return randomUUID()
  } catch {
    // 122 random bits from Math.random are enough for a one-day key
    const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0')
    return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`
  }
}
