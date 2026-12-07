import { FileStorage, fileNameFor, type FileLike } from './file-storage'

// an in-memory folder with the same behaviour as the real one: move replaces the destination
function folder() {
  const files = new Map<string, string>()
  const open = (name: string): FileLike => ({
    get exists() {
      return files.has(name)
    },
    create() {
      files.set(name, '')
    },
    async write(content: string) {
      files.set(name, content)
    },
    async text() {
      const value = files.get(name)
      if (value === undefined) throw new Error('missing')
      return value
    },
    async move(destination: FileLike, options?: { overwrite?: boolean }) {
      const to = (destination as unknown as { name: string }).name
      if (files.has(to) && !options?.overwrite) throw new Error('exists')
      files.set(to, files.get(name) ?? '')
      files.delete(name)
    },
    delete() {
      files.delete(name)
    },
    // read back by move() above
    ...({ name } as object),
  })
  return { files, storage: new FileStorage(open) }
}

describe('FileStorage', () => {
  it('returns nothing for a key that was never saved', async () => {
    const { storage } = folder()
    expect(await storage.getItem('books-query-cache')).toBeNull()
  })

  it('saves a value, reads it back and replaces it', async () => {
    const { storage, files } = folder()
    await storage.setItem('books-query-cache', '{"a":1}')
    expect(await storage.getItem('books-query-cache')).toBe('{"a":1}')
    await storage.setItem('books-query-cache', '{"a":2}')
    expect(await storage.getItem('books-query-cache')).toBe('{"a":2}')
    // no half-written temporary file is left behind
    expect([...files.keys()]).toEqual(['books-query-cache.json'])
  })

  it('removes a value', async () => {
    const { storage } = folder()
    await storage.setItem('k', 'v')
    await storage.removeItem('k')
    expect(await storage.getItem('k')).toBeNull()
    await expect(storage.removeItem('k')).resolves.toBeUndefined()
  })

  it('treats an unreadable file as empty instead of crashing the app', async () => {
    const broken = new FileStorage(() => ({
      exists: true,
      create: () => undefined,
      write: async () => undefined,
      text: async () => {
        throw new Error('disk error')
      },
      move: async () => undefined,
      delete: () => undefined,
    }))
    expect(await broken.getItem('k')).toBeNull()
  })

  it('keeps file names plain', () => {
    expect(fileNameFor('books-query-cache')).toBe('books-query-cache.json')
    expect(fileNameFor('../../etc/passwd')).toBe('_etc_passwd.json')
    expect(fileNameFor('')).toBe('value.json')
  })
})
