import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'

/** A name that is safe on every phone: letters, marks and digits of any language, dot, dash and underscore. */
export function safeFileName(name: string, fallback = 'file'): string {
  const cleaned = name
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '_')
    .replace(/^[._]+/, '')
    .slice(0, 80)
  return cleaned || fallback
}

/** Cells that start with = + - @ are read as formulas by Excel; a text cell gets a quote in front so it stays text. */
export function csvCell(value: string | number, opts: { text?: boolean } = {}): string {
  let text = String(value)
  if (opts.text && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Rows to CSV text; a leading byte order mark makes Excel read non-English text correctly. */
export function toCsv(rows: (string | number)[][], textColumns: number[] = []): string {
  const body = rows.map((row, index) => row.map((cell, col) => csvCell(cell, { text: index > 0 && textColumns.includes(col) })).join(',')).join('\n')
  return `﻿${body}`
}

export type ShareOutcome = 'shared' | 'saved' | 'unavailable'

/** Writes a file and offers it to the person's apps (WhatsApp, Drive, Gmail, Files...). */
export async function shareBytes(bytes: ArrayBuffer | Uint8Array, filename: string, mime: string): Promise<ShareOutcome> {
  const name = safeFileName(filename)
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    return 'saved'
  }
  const file = new File(Paths.cache, name)
  if (file.exists) file.delete()
  file.create()
  file.write(data)
  if (!(await Sharing.isAvailableAsync())) return 'unavailable'
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: name })
  return 'shared'
}

/** Deletes the files this app (and the photo and document pickers) left in the phone's cache: shared PDFs and CSVs, receipt photos. Called on sign-out. */
export function clearSharedFiles(): void {
  if (Platform.OS === 'web') return
  try {
    for (const item of new Directory(Paths.cache).list()) {
      if (item instanceof File) item.delete()
    }
  } catch {
    // best effort: the phone empties its cache itself when it needs room
  }
}

export function shareText(text: string, filename: string, mime: string): Promise<ShareOutcome> {
  return shareBytes(new TextEncoder().encode(text), filename, mime)
}
