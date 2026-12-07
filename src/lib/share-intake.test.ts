import {
  decideShare,
  kindOf,
  pickShared,
  readSharedParams,
  RECEIPT_MAX_BYTES,
  SHEET_MAX_BYTES,
  sharedParams,
  type SharedFile,
} from './share-intake'

const file = (over: Partial<SharedFile>): SharedFile => ({
  path: 'file:///cache/x',
  mimeType: null,
  fileName: null,
  size: 1000,
  ...over,
})

describe('kindOf', () => {
  it('knows pictures, PDFs and spreadsheets by their type', () => {
    expect(kindOf(file({ mimeType: 'image/jpeg' }))).toBe('image')
    expect(kindOf(file({ mimeType: 'image/png' }))).toBe('image')
    expect(kindOf(file({ mimeType: 'application/pdf' }))).toBe('pdf')
    expect(kindOf(file({ mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))).toBe(
      'sheet',
    )
    expect(kindOf(file({ mimeType: 'text/csv' }))).toBe('sheet')
  })

  it('falls back to the file name when the sending app only says "any file"', () => {
    expect(kindOf(file({ mimeType: 'application/octet-stream', fileName: 'Statement.PDF' }))).toBe('pdf')
    expect(kindOf(file({ mimeType: '*/*', fileName: 'ledger.xlsx' }))).toBe('sheet')
    expect(kindOf(file({ mimeType: null, path: 'content://x/books.csv?token=1' }))).toBe('sheet')
  })

  it('refuses what the app cannot use', () => {
    expect(kindOf(file({ mimeType: 'video/mp4' }))).toBeNull()
    expect(kindOf(file({ mimeType: 'application/zip', fileName: 'a.zip' }))).toBeNull()
    expect(kindOf(file({ mimeType: 'image/svg+xml' }))).toBeNull()
    expect(
      kindOf(file({ mimeType: 'application/vnd.ms-excel.sheet.macroEnabled.12', fileName: 'macro.xlsm' })),
    ).toBeNull()
  })
})

describe('pickShared', () => {
  it('uses the one file that was shared', () => {
    const r = pickShared([file({ mimeType: 'application/pdf', fileName: 'inv.pdf', size: 2000 })])
    expect(r.item).toMatchObject({ kind: 'pdf', name: 'inv.pdf', mime: 'application/pdf', size: 2000 })
    expect(r.extra).toBe(0)
  })

  it('takes the first usable file and says how many were left out', () => {
    const r = pickShared([
      file({ mimeType: 'video/mp4' }),
      file({ mimeType: 'image/jpeg', path: 'file:///b' }),
      file({ mimeType: 'image/jpeg', path: 'file:///c' }),
    ])
    expect(r.item?.uri).toBe('file:///b')
    expect(r.extra).toBe(2)
  })

  it('gives a name and type when the sending app sent none', () => {
    const r = pickShared([file({ mimeType: null, fileName: null, path: 'content://x/y.csv' })])
    expect(r.item).toMatchObject({ kind: 'sheet', name: 'shared.csv', mime: 'text/csv' })
  })

  it('has reasons for saying no', () => {
    expect(pickShared(null).refusal).toBe('nothing')
    expect(pickShared([]).refusal).toBe('nothing')
    expect(pickShared([file({ path: '' })]).refusal).toBe('nothing')
    expect(pickShared([file({ mimeType: 'video/mp4' })]).refusal).toBe('unsupported')
    expect(pickShared([file({ mimeType: 'text/csv', size: SHEET_MAX_BYTES + 1 })]).refusal).toBe('tooBig')
    expect(pickShared([file({ mimeType: 'image/jpeg', size: RECEIPT_MAX_BYTES + 1 })]).refusal).toBe('tooBig')
  })

  it('a sheet may be at most 5 MB but a photo may be bigger (it is made smaller on the phone)', () => {
    expect(pickShared([file({ mimeType: 'text/csv', size: SHEET_MAX_BYTES })]).item).toBeDefined()
    expect(pickShared([file({ mimeType: 'image/jpeg', size: 12 * 1024 * 1024 })]).item).toBeDefined()
  })

  it('an unknown size is let through (the server and the reader check again)', () => {
    expect(pickShared([file({ mimeType: 'text/csv', size: null })]).item).toBeDefined()
  })
})

describe('screen parameters', () => {
  it('carry a shared file to the screen and back', () => {
    const item = pickShared([
      file({ mimeType: 'image/jpeg', fileName: 'r.jpg', size: 5000, width: 3000, height: 4000 }),
    ]).item!
    const params = sharedParams(item, true)
    expect(params.scan).toBe('1')
    expect(readSharedParams(params)).toEqual(item)
    expect(Object.values(params).every((v) => typeof v === 'string')).toBe(true)
  })

  it('leave out what is not known and the scan flag when not asked', () => {
    const item = pickShared([file({ mimeType: 'application/pdf', size: null })]).item!
    const params = sharedParams(item)
    expect(params).not.toHaveProperty('scan')
    expect(params).not.toHaveProperty('sharedSize')
  })

  it('a screen opened without a file, or with rubbish, gets nothing', () => {
    expect(readSharedParams({})).toBeNull()
    expect(readSharedParams({ sharedUri: 'file:///a', sharedMime: 'video/mp4', sharedName: 'a.mp4' })).toBeNull()
  })
})

describe('decideShare', () => {
  const pdf = pickShared([file({ mimeType: 'application/pdf' })])
  const sheet = pickShared([file({ mimeType: 'text/csv' })])

  it('a spreadsheet opens Upload a sheet, for the owner only', () => {
    expect(decideShare(sheet, 'owner').type).toBe('openSheet')
    expect(decideShare(sheet, 'edit')).toEqual({ type: 'message', key: 'ownerOnly' })
    expect(decideShare(sheet, 'view')).toEqual({ type: 'message', key: 'ownerOnly' })
  })

  it('a picture or a PDF offers a new entry to anyone who may add entries', () => {
    expect(decideShare(pdf, 'owner').type).toBe('chooseReceipt')
    expect(decideShare(pdf, 'edit').type).toBe('chooseReceipt')
    expect(decideShare(pdf, 'view')).toEqual({ type: 'message', key: 'viewOnly' })
    expect(decideShare(pdf, 'table')).toEqual({ type: 'message', key: 'viewOnly' })
  })

  it('says why a file cannot be used, and ignores a share with no file', () => {
    expect(decideShare(pickShared([file({ mimeType: 'video/mp4' })]), 'owner')).toEqual({
      type: 'message',
      key: 'unsupported',
    })
    expect(decideShare(pickShared([file({ mimeType: 'text/csv', size: SHEET_MAX_BYTES + 1 })]), 'owner')).toEqual({
      type: 'message',
      key: 'tooBig',
    })
    expect(decideShare(pickShared(null), 'owner')).toEqual({ type: 'ignore' })
  })

  it('with no business open nothing is done yet', () => {
    expect(decideShare(pdf, undefined).type).toBe('message')
  })
})
