import contract from './contract.json'

// Every call the app makes to the API must exist in the API's own description of itself (contract.json, saved from
// its OpenAPI document by scripts/sync-contract.mjs). If the API renames or removes an endpoint, this fails here
// instead of on a phone. Calls whose path is built in a variable are not seen by this check.

const fs = jest.requireActual('fs') as typeof import('fs')
const path = jest.requireActual('path') as typeof import('path')

const METHOD: Record<string, string> = { get: 'GET', getPublic: 'GET', getBytes: 'GET', post: 'POST', postForm: 'POST', patch: 'PATCH', delete: 'DELETE' }

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sourceFiles(full)
    return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [full] : []
  })
}

/** `/businesses/${id}/tables/${x}?${query}` -> `/businesses/{}/tables/{}` */
function normalize(template: string, file: string): string {
  let t = template
  // the table hooks build the start of their paths in a helper
  if (/api[\\/]tables\.ts$/.test(file)) t = t.replace(/\$\{base\([^)]*\)\}/g, '/businesses/{}/tables')
  // a query built by a helper is added straight after the path
  t = t.replace(/\$\{query\(.*\)\}$/, '')
  // a query suffix added after the path ("/export${suffix}") is not part of the path
  return holes(t).replace(/([^/])\{\}$/, '$1').split('?')[0]
}

/** every ${...} (which may contain braces of its own) becomes {} */
function holes(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '$' && text[i + 1] === '{') {
      let depth = 0
      let j = i + 1
      for (; j < text.length; j++) {
        if (text[j] === '{') depth++
        if (text[j] === '}' && --depth === 0) break
      }
      out += '{}'
      i = j
    } else out += text[i]
  }
  return out
}

const known = new Map<string, Set<string>>()
for (const [p, methods] of Object.entries(contract as Record<string, string[]>)) known.set(p.replace(/\{[^}]*\}/g, '{}'), new Set(methods))

describe('the API contract', () => {
  const root = path.join(__dirname, '..', '..')
  const calls: { file: string; method: string; path: string }[] = []
  for (const file of sourceFiles(root)) {
    const text = fs.readFileSync(file, 'utf8')
    for (const m of text.matchAll(/\bapi\.(get|getPublic|getBytes|post|postForm|patch|delete)\s*(?:<[^>(]*>)?\(\s*(?:`([^`]*)`|'([^']*)'|"([^"]*)")/g)) {
      const raw = m[2] ?? m[3] ?? m[4]
      if (raw.startsWith('/') || raw.startsWith('${')) calls.push({ file: path.relative(root, file), method: METHOD[m[1]], path: normalize(raw, file) })
    }
  }

  it('finds the calls the app makes (so this check cannot pass by seeing nothing)', () => {
    expect(calls.length).toBeGreaterThan(60)
  })

  it('knows every one of them, with the method used', () => {
    const wrong = calls.filter((c) => !known.get(c.path)?.has(c.method)).map((c) => `${c.method} ${c.path}  (${c.file})`)
    expect([...new Set(wrong)]).toEqual([])
  })
})
