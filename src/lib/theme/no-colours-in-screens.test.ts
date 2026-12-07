// A screen or a component never writes a colour itself: it asks the theme (usePalette). That is what lets the whole
// look change from one folder. This test reads the source and fails on a colour written anywhere else.
//
// Allowed: the theme folder, tests, and three places where the colour is data and not look:
// - InvoicePreview: the invoice is drawn like the printed page (white paper, black ink) in every theme
// - TableEditSheet: the colours a person can give a table (the dot on its tab)
// - connections.ts: the colour a table has when nobody chose one
const ALLOWED = ['lib/theme/', 'components/InvoicePreview.tsx', 'components/tables/TableEditSheet.tsx', 'lib/connections.ts', 'lib/contrast.ts', 'lib/i18n/']

describe('colours in the source', () => {
  const fs = jest.requireActual('fs') as typeof import('fs')
  const path = jest.requireActual('path') as typeof import('path')

  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full)
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : []
    })
  }

  it('are only in the theme folder (and the few places that are data)', () => {
    const root = path.join(__dirname, '..', '..')
    const found: string[] = []
    for (const file of sourceFiles(root)) {
      const rel = path.relative(root, file).split(path.sep).join('/')
      if (ALLOWED.some((a) => rel.startsWith(a) || rel === a)) continue
      const text = fs.readFileSync(file, 'utf8')
      for (const match of text.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/g)) found.push(`${rel}: ${match[0]}`)
    }
    expect(found).toEqual([])
  })
})
