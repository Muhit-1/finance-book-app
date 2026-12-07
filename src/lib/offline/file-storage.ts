// A key/value store that keeps each value in its own file in the app's private folder. The phone's copy of the books
// (every row of every table) is several megabytes, more than the 6 MB the small key/value store allows on Android,
// so the saved answers live in a file instead. A value is written to a temporary file and then moved over the old one,
// so a crash half-way through never leaves a broken copy behind.

/** The little a file needs to do; the real one is expo-file-system's File, tests use a fake. */
export interface FileLike {
  exists: boolean
  create(): void
  write(content: string): Promise<void>
  text(): Promise<string>
  move(destination: FileLike, options?: { overwrite?: boolean }): Promise<void>
  delete(): void
}

export type FileFactory = (name: string) => FileLike

/** a key as a file name: letters, digits, dash and underscore only */
export function fileNameFor(key: string): string {
  return `${key.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 80) || 'value'}.json`
}

export class FileStorage {
  constructor(private readonly open: FileFactory) {}

  async getItem(key: string): Promise<string | null> {
    try {
      const file = this.open(fileNameFor(key))
      if (!file.exists) return null
      return await file.text()
    } catch {
      return null
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    const name = fileNameFor(key)
    const temp = this.open(`${name}.tmp`)
    if (temp.exists) temp.delete()
    temp.create()
    await temp.write(value)
    await temp.move(this.open(name), { overwrite: true })
  }

  async removeItem(key: string): Promise<void> {
    try {
      const file = this.open(fileNameFor(key))
      if (file.exists) file.delete()
    } catch {
      // already gone
    }
  }
}
