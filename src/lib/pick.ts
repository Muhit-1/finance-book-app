import * as DocumentPicker from 'expo-document-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import type { PickedFile } from './api/entries'
import type { SharedItem } from './share-intake'

// Receipts and invoices come from the camera, the gallery or a PDF. A phone photo is 3 to 8 MB; the server takes
// 15 MB at most and the connection may be slow, so a photo is made smaller on the phone first (the text on a
// receipt is still sharp at this size).

export const MAX_SIDE = 1600
export const JPEG_QUALITY = 0.75
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

/** The size to scale to so the longer side is at most `max`; never scales up. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (!(longest > max)) return { width, height }
  const scale = max / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export type PickResult = { file: PickedFile } | { cancelled: true } | { denied: 'camera' | 'photos' }

async function shrink(uri: string, width: number, height: number, base: string): Promise<PickedFile> {
  const target = fitWithin(width, height)
  const context = ImageManipulator.manipulate(uri)
  if (target.width !== width) context.resize({ width: target.width })
  const image = await context.renderAsync()
  const saved = await image.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG })
  return { uri: saved.uri, name: `${base}.jpg`, type: 'image/jpeg' }
}

const stamp = () => new Date().toISOString().slice(0, 10)

export async function takePhoto(): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted) return { denied: 'camera' }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return { cancelled: true }
  return { file: await shrink(asset.uri, asset.width, asset.height, `receipt-${stamp()}`) }
}

export async function chooseImage(): Promise<PickResult> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return { cancelled: true }
  return { file: await shrink(asset.uri, asset.width, asset.height, `receipt-${stamp()}`) }
}

export async function choosePdf(): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return { cancelled: true }
  return { file: { uri: asset.uri, name: asset.name || `invoice-${stamp()}.pdf`, type: 'application/pdf' } }
}

export const LOGO_SIDE = 400
// the server keeps a logo as a data address up to 800,000 characters
export const MAX_LOGO_CHARS = 800_000

export type LogoResult = { dataUri: string } | { cancelled: true } | { tooBig: true }

/** A logo for invoices: a small PNG from the gallery, as the data address the server stores. */
export async function chooseLogo(): Promise<LogoResult> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return { cancelled: true }
  const target = fitWithin(asset.width, asset.height, LOGO_SIDE)
  const context = ImageManipulator.manipulate(asset.uri)
  if (target.width !== asset.width) context.resize({ width: target.width })
  const image = await context.renderAsync()
  const saved = await image.saveAsync({ format: SaveFormat.PNG, base64: true })
  if (!saved.base64) return { cancelled: true }
  const dataUri = `data:image/png;base64,${saved.base64}`
  return dataUri.length > MAX_LOGO_CHARS ? { tooBig: true } : { dataUri }
}

export interface PickedSheet {
  name: string
  size: number
  bytes: Uint8Array
}

export type SheetResult = { sheet: PickedSheet } | { cancelled: true } | { failed: true }

/** Reads a spreadsheet or text file from a phone address into memory. */
export async function readSheetFile(uri: string, name: string, size?: number | null): Promise<SheetResult> {
  try {
    const bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer())
    return { sheet: { name, size: size ?? bytes.length, bytes } }
  } catch {
    return { failed: true }
  }
}

/** A spreadsheet or text file (.xlsx, .csv, .tsv, .txt) from the phone, read into memory. */
export async function chooseSpreadsheet(): Promise<SheetResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv', 'text/comma-separated-values', 'text/tab-separated-values', 'text/plain', 'application/vnd.ms-excel'],
      copyToCacheDirectory: true,
    })
    const asset = result.canceled ? undefined : result.assets[0]
    if (!asset) return { cancelled: true }
    return await readSheetFile(asset.uri, asset.name, asset.size)
  } catch {
    return { failed: true }
  }
}

/** A file another app shared, ready to attach to an entry: a picture is made smaller like a photo from the camera. */
export async function prepareShared(item: SharedItem): Promise<PickedFile> {
  if (item.kind === 'pdf') return { uri: item.uri, name: item.name, type: 'application/pdf' }
  const base = `receipt-${stamp()}`
  if (item.width && item.height) return shrink(item.uri, item.width, item.height, base)
  // the sending app did not say how big the picture is: look at it first
  const image = await ImageManipulator.manipulate(item.uri).renderAsync()
  return shrink(item.uri, image.width, image.height, base)
}
