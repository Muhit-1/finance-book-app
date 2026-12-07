// A screen reader needs to know that something can be pressed. Every Pressable in the app says what it is
// (accessibilityRole) within its first lines; a new one without it fails here.
const fs = jest.requireActual('fs') as typeof import('fs')
const path = jest.requireActual('path') as typeof import('path')

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === '__tests__' ? [] : files(full)
    return /\.tsx$/.test(e.name) ? [full] : []
  })
}

describe('pressables', () => {
  it('all say what they are', () => {
    const root = path.join(__dirname, '..')
    const missing: string[] = []
    for (const file of files(root)) {
      const lines = fs.readFileSync(file, 'utf8').split('\n')
      lines.forEach((line, i) => {
        if (!/<Pressable\b/.test(line)) return
        const block = lines.slice(i, i + 9).join('\n')
        if (!/accessibilityRole=/.test(block)) missing.push(`${path.relative(root, file)}:${i + 1}`)
      })
    }
    expect(missing).toEqual([])
  })
})
