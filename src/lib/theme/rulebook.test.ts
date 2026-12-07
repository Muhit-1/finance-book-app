// The rulebook (other/design-v4/App-Polish-Mock.html, section 7; values in lib/theme/tokens.ts): a screen picks a text
// variant, a corner name, a space name and an icon from the one family. It does not write its own number for a font size,
// a corner or a line height, and it does not bring a second icon set. This test reads the source and fails on that.
//
// Allowed outside the rulebook:
// - InvoicePreview: the invoice is drawn like the printed page, scaled to the width it is shown at
// - TableGrid: the sheet's zoom multiplies its own sizes
// - connections.tsx: text drawn inside the map's SVG, in map units
const ALLOWED = ['lib/theme/', 'components/InvoicePreview.tsx', 'components/tables/TableGrid.tsx', 'app/connections.tsx']

describe('the rulebook in the source', () => {
  const fs = jest.requireActual('fs') as typeof import('fs')
  const path = jest.requireActual('path') as typeof import('path')
  const src = path.join(__dirname, '..', '..')

  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full)
      return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [full] : []
    })
  }

  const files = sourceFiles(src).filter((file) => {
    const rel = path.relative(src, file).split(path.sep).join('/')
    return !ALLOWED.some((a) => rel.startsWith(a))
  })

  function offences(pattern: RegExp): string[] {
    return files.flatMap((file) => {
      const rel = path.relative(src, file).split(path.sep).join('/')
      return fs
        .readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .flatMap((line, i) => (pattern.test(line) ? [`${rel}:${i + 1}  ${line.trim().slice(0, 100)}`] : []))
    })
  }

  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(20)
  })

  it('no screen writes its own font size (use a Text variant)', () => {
    expect(offences(/fontSize\s*[:=]\s*\{?\s*[\d(]/)).toEqual([])
  })

  it('no screen writes its own line height', () => {
    expect(offences(/lineHeight\s*:\s*[\d(]/)).toEqual([])
  })

  it('no screen writes its own corner size (use radii.control, card, sheet, dock or round)', () => {
    expect(offences(/[bB]orderRadius\s*:\s*[\d(]|[bB]orderRadius\s*:\s*radius\b|[bB]orderRadius\s*:\s*space/)).toEqual([])
  })

  it('every icon comes from the one family (components/Icon.tsx)', () => {
    expect(offences(/@expo\/vector-icons/)).toEqual([])
  })
})
