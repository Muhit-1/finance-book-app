// "Share to Finance Books": the phone's Share menu in any other app (Gallery, Files, WhatsApp, Gmail, a bank app) lists
// this app for pictures, PDFs and spreadsheets. What was shared is sorted here, as plain rules, before any screen
// opens. Nothing is read or sent until the person chooses what to do with it.

export interface SharedFile {
  path: string
  mimeType: string | null
  fileName: string | null
  size: number | null
  width?: number | null
  height?: number | null
}

export type SharedKind = 'sheet' | 'image' | 'pdf'

export interface SharedItem {
  kind: SharedKind
  uri: string
  name: string
  mime: string
  size: number | null
  width: number | null
  height: number | null
}

export type ShareRefusal = 'nothing' | 'unsupported' | 'tooBig'

export interface ShareResult {
  item?: SharedItem
  refusal?: ShareRefusal
  /** more files were shared than the one used */
  extra: number
}

const SHEET_MIMES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'text/comma-separated-values',
  'text/tab-separated-values',
  'application/csv',
])

export const SHEET_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPT_MAX_BYTES = 30 * 1024 * 1024

const extensionOf = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '')

/** What a shared file is for, from its type and, when the sending app gave only a general type, its name. */
export function kindOf(file: Pick<SharedFile, 'mimeType' | 'fileName' | 'path'>): SharedKind | null {
  const mime = (file.mimeType ?? '').toLowerCase()
  const ext = extensionOf(file.fileName ?? file.path.split('?')[0])
  if (mime.startsWith('image/')) return mime === 'image/svg+xml' ? null : 'image'
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (SHEET_MIMES.has(mime) || ext === 'xlsx' || ext === 'csv' || ext === 'tsv') return 'sheet'
  return null
}

const MIME_FOR: Record<SharedKind, string> = { sheet: 'text/csv', image: 'image/jpeg', pdf: 'application/pdf' }

/** The one file to work with out of what was shared, or why none can be used. */
export function pickShared(files: SharedFile[] | null | undefined): ShareResult {
  const list = (files ?? []).filter((f) => Boolean(f.path))
  if (list.length === 0) return { refusal: 'nothing', extra: 0 }
  const usable = list.find((f) => kindOf(f) !== null)
  if (!usable) return { refusal: 'unsupported', extra: list.length - 1 }
  const kind = kindOf(usable) as SharedKind
  const limit = kind === 'sheet' ? SHEET_MAX_BYTES : RECEIPT_MAX_BYTES
  if (usable.size !== null && usable.size > limit) return { refusal: 'tooBig', extra: list.length - 1 }
  return {
    item: {
      kind,
      uri: usable.path,
      name: usable.fileName || `shared.${kind === 'pdf' ? 'pdf' : kind === 'image' ? 'jpg' : 'csv'}`,
      mime: usable.mimeType || MIME_FOR[kind],
      size: usable.size,
      width: usable.width ?? null,
      height: usable.height ?? null,
    },
    extra: list.length - 1,
  }
}

/** The screen parameters that carry a shared file to the screen that works with it. */
export type SharedParams = {
  sharedUri?: string
  sharedName?: string
  sharedMime?: string
  sharedSize?: string
  sharedWidth?: string
  sharedHeight?: string
  /** "1" = read the invoice (amount, date, name) as soon as the file is attached */
  scan?: string
}

export function sharedParams(item: SharedItem, scan = false): SharedParams {
  return {
    sharedUri: item.uri,
    sharedName: item.name,
    sharedMime: item.mime,
    ...(item.size !== null ? { sharedSize: String(item.size) } : {}),
    ...(item.width !== null ? { sharedWidth: String(item.width) } : {}),
    ...(item.height !== null ? { sharedHeight: String(item.height) } : {}),
    ...(scan ? { scan: '1' } : {}),
  }
}

/** Screen parameters back into a shared item (only a file this app would accept). */
export function readSharedParams(params: SharedParams): SharedItem | null {
  if (!params.sharedUri) return null
  const parsed = pickShared([
    {
      path: params.sharedUri,
      mimeType: params.sharedMime ?? null,
      fileName: params.sharedName ?? null,
      size: params.sharedSize ? Number(params.sharedSize) : null,
      width: params.sharedWidth ? Number(params.sharedWidth) : null,
      height: params.sharedHeight ? Number(params.sharedHeight) : null,
    },
  ])
  return parsed.item ?? null
}

export type ShareMessage = 'unsupported' | 'tooBig' | 'viewOnly' | 'ownerOnly'

export type ShareDecision =
  | { type: 'ignore' }
  | { type: 'message'; key: ShareMessage }
  | { type: 'openSheet'; item: SharedItem }
  | { type: 'chooseReceipt'; item: SharedItem; extra: number }

/**
 * What the app does with a share, given what the person may do in the business they have open: a spreadsheet goes to
 * Upload a sheet (owners only, like the menu), a picture or PDF becomes the receipt of a new entry (who may add entries).
 */
export function decideShare(
  result: ShareResult,
  access: 'owner' | 'edit' | 'view' | 'table' | undefined,
): ShareDecision {
  if (result.refusal === 'nothing') return { type: 'ignore' }
  if (result.refusal) return { type: 'message', key: result.refusal }
  const item = result.item
  if (!item) return { type: 'ignore' }
  if (item.kind === 'sheet')
    return access === 'owner' ? { type: 'openSheet', item } : { type: 'message', key: 'ownerOnly' }
  return access === 'owner' || access === 'edit'
    ? { type: 'chooseReceipt', item, extra: result.extra }
    : { type: 'message', key: 'viewOnly' }
}
