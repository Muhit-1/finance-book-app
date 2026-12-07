import { shareBytes } from '../files'
import { api } from './client'

/** Fetches an entry's receipt and hands it to the phone's viewer or share sheet. */
export async function openReceipt(businessId: string, entryId: string, filename: string) {
  const { bytes, contentType } = await api.getBytes(`/businesses/${businessId}/transactions/${entryId}/receipt`)
  return shareBytes(bytes, filename, contentType || 'application/octet-stream')
}
