import en from './en'

function keys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]))
}

// A misspelled key shows the key itself on screen. Every literal t('group.key') in the source must exist.
describe('translation keys used in the source', () => {
  const fs = jest.requireActual('fs') as typeof import('fs')
  const path = jest.requireActual('path') as typeof import('path')

  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full)
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : []
    })
  }

  it('all exist in English', () => {
    const root = path.join(__dirname, '..', '..')
    const known = new Set(keys(en as unknown as Record<string, unknown>))
    const missing: string[] = []
    for (const file of sourceFiles(root)) {
      const text = fs.readFileSync(file, 'utf8')
      for (const match of text.matchAll(/\bt\(\s*['"]([A-Za-z0-9_]+\.[A-Za-z0-9_.]+)['"]/g)) {
        if (!known.has(match[1])) missing.push(`${path.relative(root, file)}: ${match[1]}`)
      }
    }
    expect(missing).toEqual([])
  })
})

// Some rules return a key as a plain string ('entry.dateInvalid') for the screen to translate.
describe('translation keys returned by the rules', () => {
  const fs = jest.requireActual('fs') as typeof import('fs')
  const path = jest.requireActual('path') as typeof import('path')

  it('all exist in English', () => {
    const root = path.join(__dirname, '..')
    const groups = Object.keys(en).join('|')
    const known = new Set(keys(en as unknown as Record<string, unknown>))
    const pattern = new RegExp(`['"](${groups})\\.([A-Za-z0-9_]+)['"]`, 'g')
    const missing: string[] = []
    for (const name of fs.readdirSync(root)) {
      if (!/\.ts$/.test(name) || /\.test\.ts$/.test(name)) continue
      const text = fs.readFileSync(path.join(root, name), 'utf8')
      for (const match of text.matchAll(pattern)) {
        if (!known.has(`${match[1]}.${match[2]}`)) missing.push(`${name}: ${match[1]}.${match[2]}`)
      }
    }
    expect(missing).toEqual([])
  })
})
